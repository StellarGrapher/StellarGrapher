import { afterEach, describe, expect, it, vi } from "vitest";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

// next.config.js is CommonJS and reads env at load time, so each case loads a fresh copy.
const configPath = fileURLToPath(new URL("./next.config.js", import.meta.url));
const requireCjs = createRequire(import.meta.url);

type Header = { key: string; value: string };
type HeaderRule = { source: string; headers: Header[] };

async function loadHeaders(): Promise<HeaderRule[]> {
  delete requireCjs.cache[configPath];
  const config = requireCjs(configPath);
  return config.headers();
}

function headerValues(rules: HeaderRule[], source: string, key: string): string[] {
  return rules
    .filter((rule) => rule.source === source)
    .flatMap((rule) => rule.headers)
    .filter((header) => header.key === key)
    .map((header) => header.value);
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("next.config.js security headers", () => {
  it("sends HSTS on production HTTPS deployments", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://prism.example.org");

    const rules = await loadHeaders();

    expect(headerValues(rules, "/:path*", "Strict-Transport-Security")).toEqual([
      "max-age=31536000; includeSubDomains",
    ]);
  });

  it("omits HSTS on production deployments served over plain HTTP", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "http://prism.example.org");

    const rules = await loadHeaders();

    expect(headerValues(rules, "/:path*", "Strict-Transport-Security")).toEqual([]);
  });

  it("omits HSTS in production when no site URL is configured", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");

    const rules = await loadHeaders();

    expect(headerValues(rules, "/:path*", "Strict-Transport-Security")).toEqual([]);
  });

  it("omits HSTS in development even when the site URL is HTTPS", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://prism.example.org");

    const rules = await loadHeaders();

    expect(headerValues(rules, "/:path*", "Strict-Transport-Security")).toEqual([]);
  });

  it("builds a production page CSP with Horizon and RPC origins and no unsafe-eval", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_HORIZON_URL", "https://horizon.example.org/path");
    vi.stubEnv("NEXT_PUBLIC_SOROBAN_RPC_URL", "https://rpc.example.org/soroban/rpc");

    const [csp] = headerValues(await loadHeaders(), "/:path*", "Content-Security-Policy");

    expect(csp).toContain(
      "connect-src 'self' https://horizon.example.org https://rpc.example.org",
    );
    expect(csp).toContain("script-src 'self' 'unsafe-inline';");
    expect(csp).not.toContain("unsafe-eval");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
  });

  it("skips endpoint values that are not URLs", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_HORIZON_URL", "not a url");
    vi.stubEnv("NEXT_PUBLIC_SOROBAN_RPC_URL", "");

    const [csp] = headerValues(await loadHeaders(), "/:path*", "Content-Security-Policy");

    expect(csp).toContain("connect-src 'self';");
  });

  it("allows unsafe-eval for page scripts only in development", async () => {
    vi.stubEnv("NODE_ENV", "development");

    const [csp] = headerValues(await loadHeaders(), "/:path*", "Content-Security-Policy");

    expect(csp).toContain("script-src 'self' 'unsafe-inline' 'unsafe-eval';");
  });

  it("applies the locked-down API CSP after the catch-all so it wins", async () => {
    vi.stubEnv("NODE_ENV", "production");

    const rules = await loadHeaders();
    const apiRules = rules.filter((rule) => rule.source === "/api/:path*");
    const apiCsp = headerValues(rules, "/api/:path*", "Content-Security-Policy");

    expect(apiCsp).toEqual([
      "default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    ]);
    // Next.js applies matching rules in order, so the API rule must come after the catch-all.
    expect(rules.indexOf(apiRules[0])).toBeGreaterThan(
      rules.findIndex((rule) => rule.source === "/:path*"),
    );
  });
});
