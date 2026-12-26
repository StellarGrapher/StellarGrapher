import { configWarnings, NETWORKS, resolveConfig } from "./config";
import { poolConfigFromEnv } from "./pool-config";

type EnvLike = Record<string, string | undefined>;

export interface EnvReport {
  /** Problems that would make the deployment fail or serve wrong data. */
  errors: string[];
  /** Settings that work but are unsafe or incomplete for a public deployment. */
  warnings: string[];
}

/** Every NEXT_PUBLIC_NETWORK value parseNetwork understands. */
const NETWORK_VALUES: string[] = [...NETWORKS, "public", "pubnet"];

function parseHttpUrl(raw: string): URL | null {
  try {
    const url = new URL(raw);
    return url.protocol === "https:" || url.protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}

/**
 * Check a production environment before serving traffic. Without DATABASE_URL
 * the deployment is standalone, so the database settings aren't looked at.
 *
 * Messages never include the value of a setting that can hold credentials.
 */
export function validateEnv(env: EnvLike): EnvReport {
  const errors: string[] = [];
  const warnings: string[] = [];

  const network = env.NEXT_PUBLIC_NETWORK?.trim().toLowerCase();
  if (!network) {
    warnings.push("NEXT_PUBLIC_NETWORK is not set, so testnet is used.");
  } else if (!NETWORK_VALUES.includes(network)) {
    // parseNetwork falls back to testnet, which would hide the typo.
    errors.push(
      `NEXT_PUBLIC_NETWORK must be one of ${NETWORKS.join(", ")}, got ${JSON.stringify(network)}.`
    );
  }

  const config = resolveConfig(env);
  const horizonUrl = parseHttpUrl(config.horizonUrl);
  const rpcUrl = parseHttpUrl(config.sorobanRpcUrl);
  const siteUrl = parseHttpUrl(config.siteUrl);
  if (!horizonUrl) errors.push("NEXT_PUBLIC_HORIZON_URL must be an http(s) URL.");
  if (!rpcUrl) errors.push("NEXT_PUBLIC_SOROBAN_RPC_URL must be an http(s) URL.");
  if (!siteUrl) errors.push("NEXT_PUBLIC_SITE_URL must be an http(s) URL.");

  // An unknown network has no meaningful endpoints to compare against.
  if (!network || NETWORK_VALUES.includes(network)) {
    errors.push(
      ...configWarnings({
        ...config,
        // The messages quote the URL; leave out any credentials in it.
        horizonUrl: horizonUrl?.origin ?? "",
        sorobanRpcUrl: rpcUrl?.origin ?? "",
      })
    );
  }
  if (rpcUrl?.protocol === "http:") {
    warnings.push(
      "NEXT_PUBLIC_SOROBAN_RPC_URL uses http, which the Stellar SDK refuses: contract data will be unavailable."
    );
  }

  if (env.DATABASE_URL) {
    if (!/^(postgres(ql)?:\/\/|socket:|\/)/.test(env.DATABASE_URL)) {
      errors.push("DATABASE_URL must be a postgresql:// connection string.");
    }
    try {
      poolConfigFromEnv(env);
    } catch (err) {
      errors.push(`${err instanceof Error ? err.message : String(err)}.`);
    }
  }

  if (env.RATE_LIMIT_REDIS_URL && !/^rediss?:\/\//.test(env.RATE_LIMIT_REDIS_URL)) {
    errors.push("RATE_LIMIT_REDIS_URL must be a redis:// or rediss:// URL.");
  }

  if (config.network === "mainnet") {
    if (siteUrl && siteUrl.protocol !== "https:") {
      warnings.push("NEXT_PUBLIC_SITE_URL is not an https URL, so shared links point at the wrong site.");
    }
    if (env.DATABASE_URL?.includes("//prism:prism@")) {
      warnings.push("DATABASE_URL uses the default local-development password.");
    }
  }

  return { errors, warnings };
}

/**
 * Called once as the server starts (src/instrumentation.ts). Reports every
 * problem at once, then exits before any request is served if one is fatal.
 * Development servers and `next build` are left alone.
 */
export function validateStartupEnv(
  env: EnvLike = process.env,
  exit: (code: number) => void = process.exit
): void {
  if (env.NODE_ENV !== "production" || env.NEXT_PHASE === "phase-production-build") return;
  const { errors, warnings } = validateEnv(env);
  for (const warning of warnings) console.warn(`[config] ${warning}`);
  for (const error of errors) console.error(`[config] ${error}`);
  if (errors.length > 0) {
    console.error("[config] refusing to start; see ENVIRONMENT.md");
    exit(1);
  }
}
