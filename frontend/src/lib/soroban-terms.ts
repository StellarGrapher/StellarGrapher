// Plain-language definitions for the Soroban terms Prism shows, used by the
// <Term> tooltip.

const DOCS = "https://developers.stellar.org/docs";
const STORAGE_DOCS = `${DOCS}/learn/fundamentals/contract-development/storage`;

export const SOROBAN_TERMS = {
  persistentStorage: {
    definition:
      "Contract data that is archived when its TTL runs out and can be restored later. Used for data that must not be lost, such as balances.",
    docsUrl: `${STORAGE_DOCS}/persisting-data`,
  },
  temporaryStorage: {
    definition:
      "The cheapest contract data. It is permanently deleted when its TTL runs out and cannot be restored.",
    docsUrl: `${STORAGE_DOCS}/persisting-data`,
  },
  instanceStorage: {
    definition:
      "Small contract-wide data stored with the contract instance. It is loaded on every call and shares the instance's TTL.",
    docsUrl: `${STORAGE_DOCS}/persisting-data`,
  },
  ttl: {
    definition:
      "Time to live: how many more ledgers an entry stays live before it expires, unless the TTL is extended.",
    docsUrl: `${STORAGE_DOCS}/state-archival`,
  },
  footprint: {
    definition:
      "The set of ledger entries a transaction declares it will read or write. Access outside the footprint makes the call fail.",
    docsUrl: `${DOCS}/learn/fundamentals/contract-development/contract-interactions/stellar-transaction`,
  },
} as const;

export type SorobanTerm = keyof typeof SOROBAN_TERMS;
