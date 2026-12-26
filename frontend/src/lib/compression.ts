import { promisify } from "node:util";
import { brotliCompress, constants, gzip } from "node:zlib";

/** Bodies smaller than this are sent as they are; compressing them saves little. */
export const COMPRESSION_THRESHOLD_BYTES = 1024;

const brotli = promisify(brotliCompress);
const gzipAsync = promisify(gzip);

export type Encoding = "br" | "gzip";

/** Pick the encoding the client rates highest, preferring Brotli on a tie. */
export function negotiateEncoding(acceptEncoding: string | null): Encoding | null {
  if (!acceptEncoding) return null;
  const weights = new Map<string, number>();
  for (const part of acceptEncoding.split(",")) {
    const [name, ...params] = part.trim().toLowerCase().split(";");
    const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
    weights.set(name.trim(), q ? Number(q.slice(2)) || 0 : 1);
  }
  const weight = (encoding: Encoding) => weights.get(encoding) ?? weights.get("*") ?? 0;
  const br = weight("br");
  const gz = weight("gzip");
  if (br > 0 && br >= gz) return "br";
  return gz > 0 ? "gzip" : null;
}

/**
 * Compress a response body over the threshold with Brotli or gzip, whichever the
 * client accepts. Content-Length is always set, which also stops the Next.js
 * server from compressing bodies this deliberately left alone.
 */
export async function compressResponse(req: Request, res: Response): Promise<Response> {
  if (!res.body || res.headers.has("Content-Encoding")) return res;
<<<<<<< HEAD
=======
  // An event stream has no end to wait for.
  if (res.headers.get("Content-Type")?.startsWith("text/event-stream")) return res;
>>>>>>> origin/main

  let body: Buffer = Buffer.from(await res.arrayBuffer());
  const headers = new Headers(res.headers);

  if (body.byteLength > COMPRESSION_THRESHOLD_BYTES) {
    headers.append("Vary", "Accept-Encoding");
    const encoding = negotiateEncoding(req.headers.get("accept-encoding"));
    if (encoding === "br") {
      // The default quality (11) is far too slow to run on every request.
      body = await brotli(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 4 } });
    } else if (encoding === "gzip") {
      body = await gzipAsync(body);
    }
    if (encoding) headers.set("Content-Encoding", encoding);
  }

  headers.set("Content-Length", String(body.byteLength));
  return new Response(new Uint8Array(body), {
    status: res.status,
    statusText: res.statusText,
    headers,
  });
}
