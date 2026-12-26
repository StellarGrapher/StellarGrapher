import {
  GraphQLError,
  NoSchemaIntrospectionCustomRule,
  buildSchema,
  execute,
  parse,
  specifiedRules,
  validate,
  type DocumentNode,
} from "graphql";
import { parsePageRequest, type PageRequest } from "./history-cursor";
import { parseHistoryRange } from "./history-range";
import {
  getIndexedStorageEntries,
  queryIndexedContracts,
  queryIndexedEvents,
  queryIndexedInvocations,
  queryIndexedStorageChanges,
} from "./indexed-db";
import { logger } from "./logger";
import { isDatabaseTimeoutError } from "./indexed-db";
import { isValidContractId, isValidTxHash } from "./route-params";

const DEFAULT_PAGE_SIZE = 25;

/** Longest `type` or `topic` filter an event query may take. */
const MAX_EVENT_FILTER_LENGTH = 128;

/** Bounds on one request: aliases would otherwise let it run any number of database queries. */
const MAX_TOKENS = 2000;
const MAX_FIELDS_RESOLVED = 10;

const schema = buildSchema(`
  scalar JSON

  type Query {
    "Contracts the indexer saw being deployed, newest first."
    contracts(
      contractId: String
      creator: String
      "Account that signed the deployment."
      deployerAccountId: String
      ledgerFrom: Int
      ledgerTo: Int
      startTime: String
      endTime: String
      limit: Int
      cursor: String
    ): ContractPage!

    "Emitted events, newest first. Requires contractId or txHash."
    events(
      contractId: String
      txHash: String
      type: String
      "Matches events with this exact decoded topic in any position."
      topic: String
      ledgerFrom: Int
      ledgerTo: Int
      startTime: String
      endTime: String
      limit: Int
      cursor: String
    ): EventPage!

    "Contract calls, newest first. Requires contractId or txHash."
    invocations(
      contractId: String
      txHash: String
      functionName: String
      sourceAccount: String
      successful: Boolean
      ledgerFrom: Int
      ledgerTo: Int
      startTime: String
      endTime: String
      limit: Int
      cursor: String
    ): InvocationPage!

    "The live storage entries of a contract at their latest observed value."
    storage(contractId: String!, durability: String, key: String): [StorageEntry!]!

    "Every observed storage change, newest first. Requires contractId or txHash."
    storageChanges(
      contractId: String
      txHash: String
      durability: String
      key: String
      "created, updated, removed or state."
      changeType: String
      ledgerFrom: Int
      ledgerTo: Int
      startTime: String
      endTime: String
      limit: Int
      cursor: String
    ): StorageChangePage!
  }

  type ContractPage { items: [Contract!]!, nextCursor: String }
  type EventPage { items: [Event!]!, nextCursor: String }
  type InvocationPage { items: [Invocation!]!, nextCursor: String }
  type StorageChangePage { items: [StorageChange!]!, nextCursor: String }

  type Contract {
    contractId: String!
    creator: String!
    deployerAccountId: String
    deploymentLedger: Int!
    deploymentTxHash: String!
    expiresAtLedger: Int
    createdAt: String!
  }

  type Event {
    eventId: String!
    contractId: String!
    type: String!
    topic: [String!]!
    value: String!
    "Set only on contract_created events, as are salt and wasmHash."
    deployer: String
    salt: String
    wasmHash: String
    txHash: String!
    ledger: Int!
    createdAt: String!
  }

  type Invocation {
    txHash: String!
    contractId: String!
    functionName: String!
    args: JSON
    successful: Boolean!
    sourceAccount: String!
    returnValue: String
    ledger: Int!
    createdAt: String!
  }

  type StorageEntry {
    durability: String!
    key: String!
    value: String
    ledger: Int!
  }

  type StorageChange {
    contractId: String!
    durability: String!
    key: String!
    "Null when the entry was removed."
    value: String
    changeType: String!
    txHash: String!
    ledger: Int!
    createdAt: String!
  }
`);

interface Context {
  fieldsResolved: number;
}

type Args = Record<string, string | number | boolean | null | undefined>;

function badInput(code: string, message: string): GraphQLError {
  return new GraphQLError(message, { extensions: { code } });
}

function countField(context: Context) {
  context.fieldsResolved += 1;
  if (context.fieldsResolved > MAX_FIELDS_RESOLVED) {
    throw badInput("INVALID_PARAMETER", `A request may query at most ${MAX_FIELDS_RESOLVED} fields`);
  }
}

/** The same paging and range arguments the REST endpoints take, with the same validation. */
function toPageRequest(args: Args): PageRequest {
  const url = new URL("http://localhost");
  for (const name of ["limit", "cursor", "ledgerFrom", "ledgerTo", "startTime", "endTime"]) {
    if (args[name] != null) url.searchParams.set(name, String(args[name]));
  }
  const request = parsePageRequest(url, DEFAULT_PAGE_SIZE);
  if (!request) throw badInput("INVALID_CURSOR", "Invalid cursor");
  const { range, error } = parseHistoryRange(url);
  if (error) throw badInput("INVALID_RANGE", error);
  return { ...request, range };
}

function checkIds({ contractId, txHash }: Args) {
  if (contractId != null && !isValidContractId(contractId)) {
    throw badInput("INVALID_PARAMETER", "Invalid contract ID format");
  }
  if (txHash != null && !isValidTxHash(txHash)) {
    throw badInput("INVALID_PARAMETER", "Invalid transaction hash format");
  }
}

/** The history tables are only indexed by contract and transaction, so one of them has to be given. */
function checkScope(args: Args) {
  checkIds(args);
  if (args.contractId == null && args.txHash == null) {
    throw badInput("MISSING_PARAMETER", "Supply contractId or txHash");
  }
}

/** A blank filter would match nothing and fail silently, so reject it explicitly. */
function checkEventFilters({ type, topic }: Args) {
  for (const [name, value] of [["type", type], ["topic", topic]] as const) {
    if (value == null) continue;
    const text = String(value);
    if (text.trim() === "") {
      throw badInput("INVALID_PARAMETER", `${name} must not be blank`);
    }
    if (text.length > MAX_EVENT_FILTER_LENGTH) {
      throw badInput("INVALID_PARAMETER", `${name} must be at most ${MAX_EVENT_FILTER_LENGTH} characters`);
    }
  }
}

const rootValue = {
  contracts: (args: Args, context: Context) => {
    countField(context);
    checkIds(args);
    return queryIndexedContracts(args, toPageRequest(args));
  },
  events: (args: Args, context: Context) => {
    countField(context);
    checkScope(args);
    checkEventFilters(args);
    return queryIndexedEvents(args, toPageRequest(args));
  },
  invocations: (args: Args, context: Context) => {
    countField(context);
    checkScope(args);
    return queryIndexedInvocations(args, toPageRequest(args));
  },
  storage: async (args: Args & { contractId: string }, context: Context) => {
    countField(context);
    checkIds(args);
    return (await getIndexedStorageEntries(args.contractId))
      .filter((e) => args.durability == null || e.durability === args.durability)
      .filter((e) => args.key == null || e.keyDisplay === args.key)
      .map((e) => ({
        durability: e.durability,
        key: e.keyDisplay,
        value: e.valueDisplay,
        ledger: e.ledger,
      }));
  },
  storageChanges: (args: Args, context: Context) => {
    countField(context);
    checkScope(args);
    return queryIndexedStorageChanges(args, toPageRequest(args));
  },
};

/** Log unexpected failures (a database error, say) and hide their message from the client. */
function maskError(error: GraphQLError): GraphQLError {
  if (!error.originalError || error.originalError instanceof GraphQLError) return error;
  logger.error("[graphql] resolver failed", error.originalError);
  if (isDatabaseTimeoutError(error.originalError)) {
    return new GraphQLError("Database query timed out", {
      nodes: error.nodes,
      path: error.path,
      extensions: { code: "DATABASE_TIMEOUT" },
    });
  }
  return new GraphQLError("Internal server error", {
    nodes: error.nodes,
    path: error.path,
    extensions: { code: "INTERNAL_ERROR" },
  });
}

export interface GraphqlRequest {
  query: string;
  variables?: Record<string, unknown> | null;
  operationName?: string | null;
}

/** Run one GraphQL request. `status` is 400 when the document is invalid and never ran. */
export async function runGraphql({ query, variables, operationName }: GraphqlRequest) {
  let document: DocumentNode;
  try {
    document = parse(query, { maxTokens: MAX_TOKENS });
  } catch (error) {
    if (error instanceof GraphQLError) return { status: 400, body: { errors: [error] } };
    throw error;
  }

  const rules =
    process.env.NODE_ENV === "production"
      ? [...specifiedRules, NoSchemaIntrospectionCustomRule]
      : specifiedRules;
  const invalid = validate(schema, document, rules);
  if (invalid.length > 0) return { status: 400, body: { errors: invalid } };

  const context: Context = { fieldsResolved: 0 };
  const result = await execute({
    schema,
    document,
    rootValue,
    contextValue: context,
    variableValues: variables,
    operationName,
  });
  return {
    status: 200,
    body: result.errors ? { ...result, errors: result.errors.map(maskError) } : result,
  };
}
