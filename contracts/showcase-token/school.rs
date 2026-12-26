#![no_std]
//! A minimal SEP-41 token whose job is to emit every token event Prism indexes.

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, panic_with_error,
    token::TokenInterface, Address, Env, MuxedAddress, String,
};

const DAY_IN_LEDGERS: u32 = 17_280;
const PERSISTENT_THRESHOLD: u32 = DAY_IN_LEDGERS * 30;
const PERSISTENT_EXTEND_TO: u32 = DAY_IN_LEDGERS * 90;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    NegativeAmount = 1,
    InsufficientBalance = 2,
    InsufficientAllowance = 3,
    InvalidExpiration = 4,
    BalanceOverflow = 5,
}

#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    Admin,
    Metadata,
    Balance(Address),
    /// Keyed by `(from, spender)`.
    Allowance(Address, Address),
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Metadata {
    pub decimals: u32,
    pub name: String,
    pub symbol: String,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Allowance {
    pub amount: i128,
    pub expiration_ledger: u32,
}

#[contractevent(data_format = "single-value")]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Transfer {
    #[topic]
    pub from: Address,
    #[topic]
    pub to: Address,
    pub amount: i128,
}

/// The `transfer` event for a multiplexed destination. SEP-41 switches the data
/// to a map so the event can carry the destination's id.
#[contractevent(topics = ["transfer"])]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct MuxedTransfer {
    #[topic]
    pub from: Address,
    #[topic]
    pub to: Address,
    pub amount: i128,
    pub to_muxed_id: u64,
}

#[contractevent(data_format = "single-value")]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Mint {
    #[topic]
    pub to: Address,
    pub amount: i128,
}

#[contractevent(data_format = "single-value")]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Burn {
    #[topic]
    pub from: Address,
    pub amount: i128,
}

#[contractevent(data_format = "vec")]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Approve {
    #[topic]
    pub from: Address,
    #[topic]
    pub spender: Address,
    pub amount: i128,
    pub expiration_ledger: u32,
}

#[contract]
pub struct ShowcaseToken;

#[contractimpl]
impl ShowcaseToken {
    pub fn __constructor(env: Env, admin: Address, decimals: u32, name: String, symbol: String) {
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage().instance().set(
            &DataKey::Metadata,
            &Metadata {
                decimals,
                name,
                symbol,
            },
        );
    }

    pub fn admin(env: Env) -> Address {
        env.storage().instance().get(&DataKey::Admin).unwrap()
    }

    /// Create `amount` new tokens for `to`. SEP-41 leaves minting to the token,
    /// so here it is simply restricted to the admin.
    pub fn mint(env: Env, to: Address, amount: i128) {
        Self::admin(env.clone()).require_auth();
        require_non_negative(&env, amount);
        extend_instance(&env);
        credit(&env, &to, amount);
        Mint { to, amount }.publish(&env);
    }
}

#[contractimpl]
impl TokenInterface for ShowcaseToken {
    fn allowance(env: Env, from: Address, spender: Address) -> i128 {
        read_allowance(&env, &from, &spender).amount
    }

    fn approve(env: Env, from: Address, spender: Address, amount: i128, expiration_ledger: u32) {
        from.require_auth();
        require_non_negative(&env, amount);
        extend_instance(&env);

        let key = DataKey::Allowance(from.clone(), spender.clone());
        if amount == 0 {
            // Revoking is allowed with any expiration, including a past one.
            env.storage().temporary().remove(&key);
        } else {
            let ledger = env.ledger().sequence();
            if expiration_ledger < ledger {
                panic_with_error!(&env, Error::InvalidExpiration);
            }
            env.storage().temporary().set(
                &key,
                &Allowance {
                    amount,
                    expiration_ledger,
                },
            );
            let ttl = expiration_ledger - ledger;
            env.storage().temporary().extend_ttl(&key, ttl, ttl);
        }

        Approve {
            from,
            spender,
            amount,
            expiration_ledger,
        }
        .publish(&env);
    }

    fn balance(env: Env, id: Address) -> i128 {
        read_balance(&env, &id)
    }

    fn transfer(env: Env, from: Address, to: MuxedAddress, amount: i128) {
        from.require_auth();
        let to_address = to.address();
        move_balance(&env, &from, &to_address, amount);
        if let Some(to_muxed_id) = to.id() {
            MuxedTransfer {
                from,
                to: to_address,
                amount,
                to_muxed_id,
            }
            .publish(&env);
        } else {
            Transfer {
                from,
                to: to_address,
                amount,
            }
            .publish(&env);
        }
    }

    fn transfer_from(env: Env, spender: Address, from: Address, to: Address, amount: i128) {
        spender.require_auth();
        require_non_negative(&env, amount);
        spend_allowance(&env, &from, &spender, amount);
        move_balance(&env, &from, &to, amount);
        Transfer { from, to, amount }.publish(&env);
    }

    fn burn(env: Env, from: Address, amount: i128) {
        from.require_auth();
        burn_balance(&env, from, amount);
    }

    fn burn_from(env: Env, spender: Address, from: Address, amount: i128) {
        spender.require_auth();
        require_non_negative(&env, amount);
        spend_allowance(&env, &from, &spender, amount);
        burn_balance(&env, from, amount);
    }

    fn decimals(env: Env) -> u32 {
        read_metadata(&env).decimals
    }

    fn name(env: Env) -> String {
        read_metadata(&env).name
    }

    fn symbol(env: Env) -> String {
        read_metadata(&env).symbol
    }
}

fn require_non_negative(env: &Env, amount: i128) {
    if amount < 0 {
        panic_with_error!(env, Error::NegativeAmount);
    }
}

fn extend_instance(env: &Env) {
    env.storage()
        .instance()
        .extend_ttl(PERSISTENT_THRESHOLD, PERSISTENT_EXTEND_TO);
}

fn read_metadata(env: &Env) -> Metadata {
    env.storage().instance().get(&DataKey::Metadata).unwrap()
}

fn read_balance(env: &Env, id: &Address) -> i128 {
    env.storage()
        .persistent()
        .get(&DataKey::Balance(id.clone()))
        .unwrap_or(0)
}

fn write_balance(env: &Env, id: &Address, amount: i128) {
    let key = DataKey::Balance(id.clone());
    env.storage().persistent().set(&key, &amount);
    env.storage()
        .persistent()
        .extend_ttl(&key, PERSISTENT_THRESHOLD, PERSISTENT_EXTEND_TO);
}

fn credit(env: &Env, id: &Address, amount: i128) {
    match read_balance(env, id).checked_add(amount) {
        Some(balance) => write_balance(env, id, balance),
        None => panic_with_error!(env, Error::BalanceOverflow),
    }
}

fn debit(env: &Env, id: &Address, amount: i128) {
    let balance = read_balance(env, id);
    if balance < amount {
        panic_with_error!(env, Error::InsufficientBalance);
    }
    write_balance(env, id, balance - amount);
}

fn move_balance(env: &Env, from: &Address, to: &Address, amount: i128) {
    require_non_negative(env, amount);
    extend_instance(env);
    debit(env, from, amount);
    credit(env, to, amount);
}

fn burn_balance(env: &Env, from: Address, amount: i128) {
    require_non_negative(env, amount);
    extend_instance(env);
    debit(env, &from, amount);
    Burn { from, amount }.publish(env);
}

/// The live allowance; a missing or expired entry reads as zero.
fn read_allowance(env: &Env, from: &Address, spender: &Address) -> Allowance {
    let key = DataKey::Allowance(from.clone(), spender.clone());
    match env.storage().temporary().get::<_, Allowance>(&key) {
        Some(allowance) if allowance.expiration_ledger >= env.ledger().sequence() => allowance,
        _ => Allowance {
            amount: 0,
            expiration_ledger: 0,
        },
    }
}

fn spend_allowance(env: &Env, from: &Address, spender: &Address, amount: i128) {
    let allowance = read_allowance(env, from, spender);
    if allowance.amount < amount {
        panic_with_error!(env, Error::InsufficientAllowance);
    }
    if amount > 0 {
        // Overwriting keeps the entry's TTL, which approve() set to match the
        // expiration ledger.
        env.storage().temporary().set(
            &DataKey::Allowance(from.clone(), spender.clone()),
            &Allowance {
                amount: allowance.amount - amount,
                expiration_ledger: allowance.expiration_ledger,
            },
        );
    }
}

mod test;
