#![cfg(test)]

use super::*;
use soroban_sdk::{
    events::Event,
    testutils::{Address as _, Events, Ledger, MuxedAddress as _},
    Address, Env, MuxedAddress, String,
};

/// Register the token and mint 1000 units to a fresh holder.
fn setup(env: &Env) -> (ShowcaseTokenClient<'static>, Address) {
    env.mock_all_auths();
    let admin = Address::generate(env);
    let contract_id = env.register(
        ShowcaseToken,
        (
            admin,
            7u32,
            String::from_str(env, "Prism Showcase Token"),
            String::from_str(env, "PST"),
        ),
    );
    let client = ShowcaseTokenClient::new(env, &contract_id);
    let holder = Address::generate(env);
    client.mint(&holder, &1000);
    (client, holder)
}

#[test]
fn the_constructor_sets_the_metadata() {
    let env = Env::default();
    let (client, _) = setup(&env);

    assert_eq!(client.decimals(), 7);
    assert_eq!(
        client.name(),
        String::from_str(&env, "Prism Showcase Token")
    );
    assert_eq!(client.symbol(), String::from_str(&env, "PST"));
}

#[test]
fn mint_credits_the_recipient_and_emits_mint() {
    let env = Env::default();
    let (client, _) = setup(&env);
    let to = Address::generate(&env);

    client.mint(&to, &5);
    let expected = Mint {
        to: to.clone(),
        amount: 5,
    }
    .to_xdr(&env, &client.address);
    assert_eq!(env.events().all().events().last(), Some(&expected));
    assert_eq!(client.balance(&to), 5);
}

#[test]
fn transfer_moves_the_balance_and_emits_transfer() {
    let env = Env::default();
    let (client, from) = setup(&env);
    let to = Address::generate(&env);

    client.transfer(&from, &to, &300);
    let expected = Transfer {
        from: from.clone(),
        to: to.clone(),
        amount: 300,
    }
    .to_xdr(&env, &client.address);
    assert_eq!(env.events().all().events().last(), Some(&expected));
    assert_eq!(client.balance(&from), 700);
    assert_eq!(client.balance(&to), 300);
}

#[test]
fn a_transfer_to_a_muxed_address_emits_its_id() {
    let env = Env::default();
    let (client, from) = setup(&env);
    let to = MuxedAddress::generate(&env);

    client.transfer(&from, &to, &300);
    let expected = MuxedTransfer {
        from,
        to: to.address(),
        amount: 300,
        to_muxed_id: to.id().unwrap(),
    }
    .to_xdr(&env, &client.address);
    assert_eq!(env.events().all().events().last(), Some(&expected));
    assert_eq!(client.balance(&to.address()), 300);
}

#[test]
fn a_transfer_to_self_keeps_the_balance() {
    let env = Env::default();
    let (client, holder) = setup(&env);

    client.transfer(&holder, &holder, &300);
    assert_eq!(client.balance(&holder), 1000);
}

#[test]
fn burn_destroys_the_balance_and_emits_burn() {
    let env = Env::default();
    let (client, from) = setup(&env);

    client.burn(&from, &400);
    let expected = Burn {
        from: from.clone(),
        amount: 400,
    }
    .to_xdr(&env, &client.address);
    assert_eq!(env.events().all().events().last(), Some(&expected));
    assert_eq!(client.balance(&from), 600);
}

#[test]
fn approve_emits_approve_and_the_allowance_is_spent_down() {
    let env = Env::default();
    let (client, from) = setup(&env);
    let spender = Address::generate(&env);
    let to = Address::generate(&env);
    let expiration_ledger = env.ledger().sequence() + 100;

    client.approve(&from, &spender, &500, &expiration_ledger);
    let expected = Approve {
        from: from.clone(),
        spender: spender.clone(),
        amount: 500,
        expiration_ledger,
    }
    .to_xdr(&env, &client.address);
    assert_eq!(env.events().all().events().last(), Some(&expected));
    assert_eq!(client.allowance(&from, &spender), 500);

    client.transfer_from(&spender, &from, &to, &200);
    client.burn_from(&spender, &from, &100);
    assert_eq!(client.allowance(&from, &spender), 200);
    assert_eq!(client.balance(&from), 700);
    assert_eq!(client.balance(&to), 200);

    assert_eq!(
        client.try_transfer_from(&spender, &from, &to, &201),
        Err(Ok(Error::InsufficientAllowance.into()))
    );
}

#[test]
fn an_expired_allowance_reads_as_zero() {
    let env = Env::default();
    let (client, from) = setup(&env);
    let spender = Address::generate(&env);
    let expiration_ledger = env.ledger().sequence() + 5;

    client.approve(&from, &spender, &500, &expiration_ledger);
    env.ledger().with_mut(|l| l.sequence_number += 5);
    assert_eq!(client.allowance(&from, &spender), 500);

    env.ledger().with_mut(|l| l.sequence_number += 1);
    assert_eq!(client.allowance(&from, &spender), 0);
    assert_eq!(
        client.try_burn_from(&spender, &from, &1),
        Err(Ok(Error::InsufficientAllowance.into()))
    );
    assert_eq!(
        client.try_approve(&from, &spender, &500, &expiration_ledger),
        Err(Ok(Error::InvalidExpiration.into()))
    );
}

#[test]
fn invalid_amounts_are_rejected() {
    let env = Env::default();
    let (client, from) = setup(&env);
    let to = Address::generate(&env);

    assert_eq!(
        client.try_transfer(&from, &to, &1001),
        Err(Ok(Error::InsufficientBalance.into()))
    );
    assert_eq!(
        client.try_transfer(&from, &to, &-1),
        Err(Ok(Error::NegativeAmount.into()))
    );
    assert_eq!(
        client.try_mint(&from, &i128::MAX),
        Err(Ok(Error::BalanceOverflow.into()))
    );
    assert_eq!(client.balance(&from), 1000);
}

#[test]
fn mint_requires_the_admins_authorization() {
    let env = Env::default();
    let (client, _) = setup(&env);
    let to = Address::generate(&env);

    env.set_auths(&[]);
    assert!(client.try_mint(&to, &1).is_err());
}
