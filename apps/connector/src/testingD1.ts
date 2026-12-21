/**
 * Test support, imported only by tests: Miniflare's D1 with each statement (or batch) run inside workerd in one request. Through
 * Miniflare's own binding proxy (`getD1Database`) a statement took three round trips, `prepare` and `bind` synchronous ones that
 * block the test's thread while a helper thread fetches: on a busy PC (1.12.2026) about 70 ms and 20 ms of the test process's CPU
 * per statement, against 27 ms here, and tests of hundreds of statements ran past their timeouts. `bind` refuses at once what D1's
 * `bind` refuses (undefined, a bigint, an object that isn't bytes), with its message; the rest crosses as JSON with what JSON can't
 * hold tagged (non-finite numbers, bytes), so D1 binds exactly what it would through its own binding. Its errors come back with
 * their message.
 */
import type { Miniflare } from "miniflare";
import type { D1Database, D1Statement } from "./d1Store";

/** The tags; a bound value or a row from D1 never holds an object, so a tagged one can't be a real value. */
const TAG = "__d1";

/** The Worker that runs the statements against its D1 binding `DB`. */
export const D1_EXECUTOR = `
const TAG = "${TAG}";
const bytes = (base64) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)).buffer;
const decode = (value) => {
  if (value === null || typeof value !== "object") return value;
  const [kind, raw] = value[TAG];
  return kind === "number" ? Number(raw) : bytes(raw);
};
const encode = (_key, value) =>
  value instanceof ArrayBuffer ? { [TAG]: ["bytes", btoa(String.fromCharCode(...new Uint8Array(value)))] } : typeof value === "bigint" ? { [TAG]: ["bigint", String(value)] } : value;
export default {
  async fetch(request, env) {
    const { statements, method } = await request.json();
    try {
      const prepared = statements.map(({ sql, params }) => (params ? env.DB.prepare(sql).bind(...params.map(decode)) : env.DB.prepare(sql)));
      const result = method === "batch" ? await env.DB.batch(prepared) : await prepared[0][method]();
      return new Response(JSON.stringify({ result }, encode));
    } catch (error) {
      return new Response(JSON.stringify({ error: String(error?.message ?? error) }));
    }
  },
};
`;

/** A statement as it crosses: its values already tagged. */
type Sent = { sql: string; params: unknown[] | null };

const refused = (value: unknown) =>
  new Error(`D1_TYPE_ERROR: Type '${typeof value}' not supported for value '${String(value)}'`);
const isByte = (n: unknown) => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= 255;

/**
 * `value` as it crosses, or what D1's `bind` throws for it. Bytes as D1 reads them (seen 1.12.2026 through Miniflare's binding): an
 * ArrayBuffer's bytes, a typed array's or DataView's elements each cut to a byte (an `Int16Array` of 300 binds 44), an array only
 * of bytes.
 */
function tagged(value: unknown): unknown {
  if (value === null || typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value : { [TAG]: ["number", String(value)] };
  let bytes: Uint8Array | null = null;
  if (value instanceof ArrayBuffer) bytes = new Uint8Array(value);
  else if (ArrayBuffer.isView(value)) bytes = Uint8Array.from(value as unknown as ArrayLike<number>);
  else if (Array.isArray(value) && value.every(isByte)) bytes = Uint8Array.from(value as number[]);
  if (bytes === null) throw refused(value);
  return { [TAG]: ["bytes", Buffer.from(bytes).toString("base64")] };
}

const untagged = (_key: string, value: unknown) => {
  if (value === null || typeof value !== "object" || !(TAG in value)) return value;
  const [kind, raw] = (value as Record<string, [string, string]>)[TAG]!;
  return kind === "bytes" ? new Uint8Array(Buffer.from(raw, "base64")).buffer : BigInt(raw);
};

/** `mf`'s D1 (its script `D1_EXECUTOR`, its D1 binding `DB`) through one request per statement or batch. */
export function bridgedD1(mf: Miniflare): D1Database {
  const send = async (statements: Sent[], method: string) => {
    const body = JSON.stringify({ statements, method });
    const response = await mf.dispatchFetch("http://d1.test/", { method: "POST", body });
    const answer = JSON.parse(await response.text(), untagged) as { result?: unknown; error?: string };
    if (answer.error !== undefined) throw new Error(answer.error);
    return answer.result as never;
  };
  const statement = (sent: Sent): D1Statement & { sent: Sent } => ({
    sent,
    bind: (...values) => statement({ sql: sent.sql, params: values.map(tagged) }),
    first: () => send([sent], "first"),
    all: () => send([sent], "all"),
    run: () => send([sent], "run"),
  });
  return {
    prepare: (sql) => statement({ sql, params: null }),
    batch: (statements) =>
      send(
        statements.map((one) => (one as ReturnType<typeof statement>).sent),
        "batch",
      ),
  };
}
