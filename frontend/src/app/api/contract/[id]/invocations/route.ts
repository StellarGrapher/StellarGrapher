import { NextResponse } from "next/server";
import { getInvocationHistoryPage } from "@/lib/soroban";
import { parsePageRequest } from "@/lib/history-cursor";
import { parseHistoryRange } from "@/lib/history-range";
import { parseSortParams } from "@/lib/sort-params";
import { INVOCATION_PAGE_SIZE } from "@/lib/contract-lists";
import { rateLimitRequest } from "@/lib/rate-limit";
import { isValidContractId } from "@/lib/route-params";
import { xdr, scValToNative } from "@stellar/stellar-sdk";
import { apiError } from "@/lib/api-error";
import { apiRoute, methodNotAllowed } from "@/lib/api-route";

export const dynamic = "force-dynamic";

interface Params { params: { id: string } }

const DEFAULT_RATE_LIMIT_MAX_ENTRIES = 10_000;

interface DecodedArg {
  type: string;
  value: unknown;
  raw: string;
  decoded: boolean;
}

function decodeScVal(raw: string): DecodedArg {
  try {
    const scVal = xdr.ScVal.fromXDR(raw, "base64");
    const native = scValToNative(scVal);
    return {
      type: scVal.switch().name,
      value: normalizeNative(native),
      raw,
      decoded: true,
    };
  } catch {
    return { type: "unknown", value: raw, raw, decoded: false };
  }
}

function normalizeNative(value: unknown): unknown {
  if (typeof value === "bigint") return value.toString();
  if (value instanceof Uint8Array) return Buffer.from(value).toString("hex");
  if (Array.isArray(value)) return value.map(normalizeNative);
  if (value && typeof value === "object") {
    if (value instanceof Map) {
      return Array.from(value.entries()).map(([k, v]) => [
        normalizeNative(k),
        normalizeNative(v),
      ]);
    }
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([k, v]) => [
        k,
        normalizeNative(v),
      ]),
    );
  }
  return value;
}

function decodeArgs(args: unknown): DecodedArg[] {
  if (!Array.isArray(args)) return [];
  return args.map((arg) =>
    typeof arg === "string"
      ? decodeScVal(arg)
      : { type: "unknown", value: arg, raw: String(arg), decoded: false },
  );
}

function resolveRateLimitMaxEntries(): number {
  const raw = process.env.RATE_LIMIT_MAX_ENTRIES?.trim();
  if (!raw) {
    return DEFAULT_RATE_LIMIT_MAX_ENTRIES;
  }

  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return DEFAULT_RATE_LIMIT_MAX_ENTRIES;
  }

  return parsed;
}

function resolveAllowedOrigin(req: Request): string | null {
  const configured = process.env.CORS_ALLOWED_ORIGINS?.trim();
  const origin = req.headers.get("origin");

  if (!configured || configured === "*") {
    return "*";
  }

  const allowed = configured
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  if (origin && allowed.includes(origin)) {
    return origin;
  }

  return null;
}

function corsHeaders(req: Request): Record<string, string> {
  const allowedOrigin = resolveAllowedOrigin(req);
  const headers: Record<string, string> = {
    Vary: "Origin",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Request-ID",
    "Access-Control-Expose-Headers": "X-Request-ID",
    "Access-Control-Max-Age": "600",
  };

  if (allowedOrigin) {
    headers["Access-Control-Allow-Origin"] = allowedOrigin;
  }

  return headers;
}

export async function OPTIONS(req: Request) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(req) });
}

function csvCell(value: unknown): string {
  const text =
    value === null || value === undefined
      ? ""
      : typeof value === "string"
        ? value
        : JSON.stringify(value) ?? String(value);
  const safeText = /^[\t\r ]*[=+\-@]/.test(text) ? `'${text}` : text;
  return /[",\n\r]/.test(safeText) ? `"${safeText.replace(/"/g, '""')}"` : safeText;
}

const SORT_KEYS = ["ledger", "timestamp", "function"] as const;

export const GET = apiRoute(async (req: Request, { params }: Params) => {
  const cors = corsHeaders(req);

  const limited = rateLimitRequest(req, {
    scope: "contract-invocations",
    maxEntries: resolveRateLimitMaxEntries(),
  });
  if (limited) {
    for (const [key, value] of Object.entries(cors)) {
      limited.headers.set(key, value);
    }
    return limited;
  }

  if (!isValidContractId(params.id)) {
    return NextResponse.json({ error: "Invalid contract ID format" }, { status: 400, headers: cors });
  }

  const url = new URL(req.url);
  const format = url.searchParams.get("format");

  const { range, error: rangeError } = parseHistoryRange(url);
  if (rangeError) {
    return apiError(400, "INVALID_RANGE", rangeError, { headers: cors });
  }

  if (format === "csv") {
    const request = parsePageRequest(url, INVOCATION_PAGE_SIZE);
    if (!request) {
      return apiError(400, "INVALID_CURSOR", "Invalid cursor", { headers: cors });
    }

    const { items } = await getInvocationHistoryPage(params.id, { ...request, range });
    const header = ["ledger", "timestamp", "txHash", "function", "args", "successful"];
    const rows = items.map((invocation) =>
      [
        invocation.ledger,
        invocation.timestamp,
        invocation.txHash,
        invocation.functionName ?? "",
        invocation.args ?? [],
        invocation.successful,
      ]
        .map(csvCell)
        .join(",")
    );
    const csv = [header.join(","), ...rows].join("\n");
    const fileId = params.id.replace(/[^A-Za-z0-9_-]/g, "_");

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="invocations-${fileId}.csv"`,
        ...cors,
      },
    });
  }

  const request = parsePageRequest(url, INVOCATION_PAGE_SIZE);
  if (!request) {
    return apiError(400, "INVALID_CURSOR", "Invalid cursor", { headers: cors });
  }

  const { sort, error: sortError } = parseSortParams(url, SORT_KEYS);
  if (sortError) {
    return apiError(400, "INVALID_SORT", sortError, { headers: cors });
  }
  const { items, nextCursor } = await getInvocationHistoryPage(params.id, { ...request, range });

  const sorted = sort
    ? [...items].sort((a, b) => {
        const getValue = (item: (typeof items)[number]) => {
          if (sort.key === "function") return item.functionName ?? "";
          return sort.key === "ledger" ? item.ledger : item.timestamp;
        };
        const av = getValue(a);
        const bv = getValue(b);
        const comparison =
          typeof av === "number" && typeof bv === "number"
            ? av - bv
            : String(av).localeCompare(String(bv));
        return sort.dir === "asc" ? comparison : -comparison;
      })
    : items;

  const invocations = sorted.map((item) => ({
    ...item,
    decodedArgs: decodeArgs(item.args),
  }));
  return NextResponse.json({ invocations, nextCursor }, { headers: cors });
}, (req, res) => {
  for (const [key, value] of Object.entries(corsHeaders(req))) res.headers.set(key, value);
  return res;
});

export const { POST, PUT, PATCH, DELETE } = {
  POST: methodNotAllowed("GET, OPTIONS"),
  PUT: methodNotAllowed("GET, OPTIONS"),
  PATCH: methodNotAllowed("GET, OPTIONS"),
  DELETE: methodNotAllowed("GET, OPTIONS"),
};
