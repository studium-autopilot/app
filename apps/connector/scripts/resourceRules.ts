/**
 * What `wrangler.toml`'s top level may bind so that a deploy creates nothing on Cloudflare (docs/relay.md › Going live):
 * wrangler 4.157 provisions by default, so a binding whose resource doesn't exist has the deploy make it, a D1 database named
 * without an id outside the EU. `resource-guard.mjs` hands `refusals` wrangler's own reading of the top level
 * (`unstable_readConfig`), never the file's text: TOML spells a binding in more ways than a text match finds. Node strips the
 * types when that script imports this file.
 *
 * The rule, by kind of resource wrangler provisions (`PROVISIONED`):
 * - D1: every database has a real id, which binds it and creates nothing. The connector's own (`DB`) may hold the placeholder,
 *   which `deploy-phase3.sh`'s step 1 replaces with the id of the database it makes in the EU before anything deploys.
 * - R2: only the buckets that exist, each with `jurisdiction = "eu"` (a bucket is its name in its jurisdiction, so the same name
 *   without it is another bucket, made in the default one): the text packs' bucket, and the relay's once the relay is live.
 * - Every other kind: none; the connector uses none of them.
 * - The relay's switch `SYNC_RELAY = "on"` only once the relay is live.
 * The relay is live when the top level binds `RELAY` with a real id other than the connector's (`DB`'s): its database and bucket
 * are made together, before that block comes in (docs/relay.md › Going live). Bucket names and bindings are checked by name only;
 * whether a real id is the right database, only Cloudflare knows.
 */

export const PLACEHOLDER = "00000000-0000-4000-8000-000000000000";
export const TEXT_BUCKET = "studium-autopilot-texts";
export const RELAY_BUCKET = "studium-autopilot-sync";

/** The config fields of the bindings wrangler 4.157 provisions (`HANDLERS` in its `wrangler-dist/cli.js`). */
export const PROVISIONED = [
  "kv_namespaces",
  "d1_databases",
  "r2_buckets",
  "ai_search_namespaces",
  "agent_memory",
  "queues",
  "dispatch_namespaces",
  "flagship",
] as const;

/** The part of wrangler's reading this rule looks at. */
export interface TopLevel {
  d1_databases?: { binding: string; database_id?: string }[];
  r2_buckets?: { binding: string; bucket_name?: string; jurisdiction?: string }[];
  vars?: Record<string, unknown>;
  [field: string]: unknown;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** An id Cloudflare gave: a UUID, not one of the placeholders (`00000000-…`, the dev Worker's too). */
const realId = (id: string | undefined) => id !== undefined && UUID.test(id) && !id.startsWith("00000000-");
/** No binding of a kind: an empty list, or an object of empty lists (`queues`: producers and consumers). */
const none = (value: unknown) =>
  value === undefined ||
  (Array.isArray(value)
    ? value.length === 0
    : typeof value === "object" && value !== null && Object.values(value).every(none));

/** Two ids naming one database: a UUID is the same in capitals, and Cloudflare isn't known to tell them apart. */
const sameId = (a: string | undefined, b: string | undefined) =>
  a !== undefined && b !== undefined && a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Why a deploy of this top level would have wrangler provision a resource or bind the relay to the connector's database, one line
 * each naming the fix; none when it does neither.
 */
export function refusals(top: TopLevel): string[] {
  const d1 = top.d1_databases ?? [];
  const connectorId = d1.find((db) => db.binding === "DB")?.database_id;
  const live = d1.some(
    (db) => db.binding === "RELAY" && realId(db.database_id) && !sameId(db.database_id, connectorId),
  );
  const found: string[] = [];
  if (d1.some((db) => db.binding === "RELAY" && sameId(db.database_id, connectorId))) {
    found.push(
      "D1 binding RELAY has the connector's database id (DB's): the relay's database is its own; make it with --jurisdiction eu and write its id",
    );
  }
  for (const db of d1) {
    if (realId(db.database_id) || (db.binding === "DB" && db.database_id === PLACEHOLDER)) continue;
    found.push(
      `D1 binding ${db.binding} has no database's real id (${db.database_id ?? "none"}): wrangler would create a database outside the EU, or bind one that doesn't exist; make it with --jurisdiction eu first and write its id`,
    );
  }
  const buckets = live ? [TEXT_BUCKET, RELAY_BUCKET] : [TEXT_BUCKET];
  for (const bucket of top.r2_buckets ?? []) {
    if (!buckets.includes(bucket.bucket_name ?? "")) {
      found.push(
        `R2 binding ${bucket.binding} names the bucket ${bucket.bucket_name}, which wrangler would create (existing: ${buckets.join(", ")}${live ? "" : `; ${RELAY_BUCKET} comes with the relay's database, docs/relay.md › Going live`})`,
      );
    } else if (bucket.jurisdiction !== "eu") {
      found.push(
        `R2 binding ${bucket.binding} names ${bucket.bucket_name} without jurisdiction = "eu": wrangler would create a bucket of that name outside the EU`,
      );
    }
  }
  for (const field of PROVISIONED) {
    if (field !== "d1_databases" && field !== "r2_buckets" && !none(top[field]))
      found.push(
        `${field}: the connector binds none, and wrangler would create what doesn't exist; make it first, then add it to resourceRules.ts`,
      );
  }
  if (top.vars?.SYNC_RELAY === "on" && !live)
    found.push(
      "the switch SYNC_RELAY is on without the relay's database (binding RELAY with its real id): make the relay's database and bucket first (docs/relay.md › Going live)",
    );
  return found;
}
