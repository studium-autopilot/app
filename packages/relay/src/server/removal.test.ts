/**
 * A space's deletion against the requests that race it (`space.ts`, `members.ts`, `janitor.ts`): rows go before objects, and only
 * while the deletion still applies, so a join, an upgrade or an upload answered before is never wiped after its answer. A space
 * whose last device left takes no join, and a lookup another space's join holds is refused, not a server error.
 */
import { describe, expect, it } from "vitest";
import { fakeRelay } from "../testing/fake/fakeRelay";
import { inviteSpace, joinSpace, newPathId, newToken, putFile, sealedBytes } from "../testing/fake/client";
import { DAY_MS } from "../testing/suites/world";
import type { RelayDeps } from "./deps";
import { runJanitor } from "./janitor";
import { removeSpace } from "./space";
import type { RelayDb, RelayStatement } from "./storage";

const ROOMY = { statements: 1_000, rowsWritten: 100_000 };

async function world() {
  const relay = await fakeRelay();
  const deps = (db: RelayDb = relay.db) => ({ db, bucket: relay.bucket, clock: { now: relay.now }, log: () => undefined }) as unknown as RelayDeps;
  const post = (path: string, body: object, authorization?: string) =>
    relay.fetch(`${relay.origin}/v1/sync/${path}`, { method: "POST", headers: { "content-type": "application/json", ...(authorization ? { authorization } : {}) }, body: JSON.stringify(body) });
  const space = () => inviteSpace(relay.fetch, relay.origin, relay.invite);
  return { relay, deps, post, space };
}

describe("a space's deletion against the requests racing it", () => {
  it("takes no join into a space whose last device left", async () => {
    const { relay, post, space } = await world();
    const member = await space();
    const lookup = newToken();
    expect((await post("join", { lookup, blob: newToken() }, member.authorization)).status).toBe(201);
    // Between the last removal's batch and the space's deletion.
    await relay.rows("UPDATE relay_space SET devices = 0 WHERE id = ?1", member.space);
    expect((await post("join/claim", { lookup, token: newToken() })).status).toBe(404);
    expect(await relay.rows("SELECT slot FROM relay_device WHERE space = ?1", member.space)).toHaveLength(1);
  });

  it("clears the space's open join with its last device", async () => {
    const { relay, post, space } = await world();
    const member = await space();
    const other = await joinSpace(relay.fetch, relay.origin, member);
    const lookup = newToken();
    expect((await post("join", { lookup, blob: newToken() }, member.authorization)).status).toBe(201);
    await relay.fetch(`${relay.origin}/v1/sync/devices/${other.slot}`, { method: "DELETE", headers: { authorization: member.authorization } });
    expect((await relay.rows<{ join_lookup: string | null }>("SELECT join_lookup FROM relay_space WHERE id = ?1", member.space))[0]?.join_lookup).toBe(lookup);
    await relay.fetch(`${relay.origin}/v1/sync/devices/${member.slot}`, { method: "DELETE", headers: { authorization: member.authorization } });
    expect((await post("join/claim", { lookup, token: newToken() })).status).toBe(404);
    expect(await relay.rows("SELECT id FROM relay_space WHERE id = ?1", member.space)).toEqual([]);
  });

  it("leaves a space a device joined after its last one left, its rows and its objects", async () => {
    const { relay, deps, space } = await world();
    const member = await space();
    const other = await joinSpace(relay.fetch, relay.origin, member);
    expect((await putFile(relay.fetch, relay.origin, other, newPathId(), sealedBytes(1), 29 + 4096)).status).toBe(200);
    const objects = await relay.objects();
    expect(await removeSpace(deps(), member.space, { sql: "devices = 0", values: [] })).toBe(false);
    expect(await relay.rows("SELECT slot FROM relay_device WHERE space = ?1", member.space)).toHaveLength(2);
    expect(await relay.objects()).toEqual(objects);
  });

  it("deletes the rows before the objects", async () => {
    const { relay, space } = await world();
    const member = await space();
    await joinSpace(relay.fetch, relay.origin, member);
    expect((await putFile(relay.fetch, relay.origin, member, newPathId(), sealedBytes(1), 29 + 4096)).status).toBe(200);
    const rowsAtDelete: number[] = [];
    const bucket = { ...relay.bucket, delete: async (keys: readonly string[]) => {
      rowsAtDelete.push((await relay.rows("SELECT id FROM relay_space WHERE id = ?1", member.space)).length);
      return relay.bucket.delete(keys);
    } };
    const deps = { db: relay.db, bucket, clock: { now: relay.now }, log: () => undefined } as unknown as RelayDeps;
    expect(await removeSpace(deps, member.space)).toBe(true);
    expect(rowsAtDelete).toEqual([0]);
    expect((await relay.objects()).filter((key) => key.startsWith(`${member.space}/`))).toEqual([]);
  });

  it("the janitor leaves a lone space a device joined after it selected the space", async () => {
    const { relay, deps, space } = await world();
    const member = await space();
    expect((await putFile(relay.fetch, relay.origin, member, newPathId(), sealedBytes(1), 29 + 4096)).status).toBe(200);
    relay.advance(8 * DAY_MS);
    let joined = false;
    // The join lands right after the janitor read the spaces that fell due.
    const racing: RelayDb = {
      prepare: (sql) => {
        const statement = relay.db.prepare(sql);
        if (!sql.startsWith("SELECT id, files")) return statement;
        const late = (inner: RelayStatement): RelayStatement => ({
          bind: (...values) => late(inner.bind(...values)),
          all: async <T>() => {
            const answer = await inner.all<T>();
            if (!joined) {
              joined = true;
              await joinSpace(relay.fetch, relay.origin, member);
            }
            return answer;
          },
          run: () => inner.run(),
        });
        return late(statement);
      },
      batch: (statements) => relay.db.batch(statements),
    };
    const report = await runJanitor(deps(racing), ROOMY);
    expect([joined, report.lone]).toEqual([true, 0]);
    expect(await relay.rows("SELECT slot FROM relay_device WHERE space = ?1", member.space)).toHaveLength(2);
    expect((await relay.objects()).filter((key) => key.startsWith(`${member.space}/`))).toHaveLength(1);
  });

  it("refuses a join whose lookup another space's open join holds, as 409", async () => {
    const { post, space } = await world();
    const [first, second] = [await space(), await space()];
    const lookup = newToken();
    expect((await post("join", { lookup, blob: newToken() }, first.authorization)).status).toBe(201);
    const taken = await post("join", { lookup, blob: newToken() }, second.authorization);
    expect([taken.status, ((await taken.json()) as { error: string }).error]).toEqual([409, "join_taken"]);
  });
});
