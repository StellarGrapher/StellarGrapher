// Production environment validation, kept free of imports with side effects so
// it can run before anything connects.
import { log } from "./logger.js";

type Env = Record<string, string | undefined>;

/**
 * What is wrong with a production environment, as one message per problem.
 *
 * Outside production the indexer falls back to testnet's public RPC, which is
 * handy locally but would silently index the wrong network in a deployment.
 * Messages leave values out, since both URLs can hold credentials.
 */
export function productionEnvErrors(env: Env): string[] {
  const errors: string[] = [];

  const databaseUrl = env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    errors.push("DATABASE_URL is required");
  } else if (!/^postgres(ql)?:\/\//.test(databaseUrl)) {
    errors.push("DATABASE_URL must be a postgresql:// connection string");
  }

  // SOROBAN_RPC_URLS wins when both are set, matching parseRpcUrls.
  const list = (env.SOROBAN_RPC_URLS ?? "")
    .split(",")
    .map((url) => url.trim())
    .filter((url) => url !== "");
  const name = list.length > 0 ? "SOROBAN_RPC_URLS" : "SOROBAN_RPC_URL";
  const urls = list.length > 0 ? list : [env.SOROBAN_RPC_URL?.trim() ?? ""];
  if (urls[0] === "") {
    errors.push("SOROBAN_RPC_URL or SOROBAN_RPC_URLS is required");
  } else if (!urls.every(isHttpsUrl)) {
    // The Stellar SDK refuses plain http endpoints.
    errors.push(`${name} must contain only https URLs`);
  }

  return errors;
}

function isHttpsUrl(raw: string): boolean {
  try {
    return new URL(raw).protocol === "https:";
  } catch {
    return false;
  }
}

/** Log every problem and exit when NODE_ENV is production and the environment is invalid. */
export function requireValidProductionEnv(
  env: Env = process.env,
  exit: (code: number) => void = process.exit
): void {
  if (env.NODE_ENV !== "production") return;
  const errors = productionEnvErrors(env);
  if (errors.length === 0) return;
  for (const problem of errors) {
    log.error("invalid production environment", { problem, fatal: true });
  }
  exit(1);
}
