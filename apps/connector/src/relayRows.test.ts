/**
 * What each relay route costs in D1, measured by D1 itself (`meta.rows_read`, `meta.rows_written`) on Miniflare's D1: the whole
 * request, every statement it runs, the janitor's and the sweep's runs included. The figures are pinned, so a change that costs
 * a row more fails here and is weighed against the relay's budget (design §3a: rows written bind first). The table is printed for
 * the design's capacity figures. The relay's own counters write only in their flushes (the day row, every 200 requests or 5
 * minutes), with a creation (its day's count) and with what a device's row takes anyway: their rows are pinned here too.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { heldBody, joinAttestation, listFiles, newPathId, newSealedLabel, newToken, openSpace, putFile, sealedBytes, type Member } from "@studium-autopilot/relay/testing";
import { miniflareWorld, type MiniflareWorld } from "./testingRelay";

let world: MiniflareWorld;
beforeAll(async () => void (world = await miniflareWorld()), 120_000);
afterAll(() => world?.dispose?.());

type Cost = { statements: number; read: number; written: number };
const table: Record<string, Cost> = {};

async function cost(what: string, action: () => Promise<unknown>): Promise<Cost> {
  const before = { ...world.usage };
  await action();
  await world.settled();
  const spent = { statements: world.usage.statements - before.statements, read: world.usage.rowsRead - before.rowsRead, written: world.usage.rowsWritten - before.rowsWritten };
  table[what] = spent;
  return spent;
}

const ok = async (response: Promise<Response> | Response, status: number) => {
  const answer = await response;
  expect(answer.status, await answer.clone().text()).toBe(status);
  return answer;
};
const post = (path: string, body: unknown, member?: Member) =>
  world.fetch(`${world.origin}${path}`, { method: "POST", headers: member ? { authorization: member.authorization } : {}, body: JSON.stringify(body) });
const put = (member: Member, pathId: string, blocks = 1) => putFile(world.fetch, world.origin, member, pathId, sealedBytes(blocks), 29 + blocks * 4096);

describe("the relay's rows in D1, per route", () => {
  it("costs what the design's capacity assumes, a PUT's rows written measured whole", async () => {
    // The isolate's first request reads the brake row; the routes are measured after it, as nearly every request meets them.
    await ok(post("/v1/sync/challenge", { kind: "invite" }), 200);
    let challenge = "";
    await cost("POST /challenge", async () => (challenge = ((await (await ok(post("/v1/sync/challenge", { kind: "invite" }), 200)).json()) as { challenge: string }).challenge));
    const token = newToken();
    let first: Member = { space: "", slot: "", token, authorization: "" };
    await cost("POST /space", async () => {
      const made = (await (await ok(post("/v1/sync/space", { challenge, token, proof: { kind: "invite", invite: world.invite } }), 201)).json()) as { space: string; slot: string };
      first = { space: made.space, slot: made.slot, token, authorization: `Bearer ${made.space}.${made.slot}.${token}` };
    });
    const lookup = newToken();
    await cost("POST /join", () => ok(post("/v1/sync/join", { lookup, blob: newToken() }, first), 201));
    const joinedToken = newToken();
    let second: Member = first;
    await cost("POST /join/claim", async () => {
      const claimed = (await (await ok(post("/v1/sync/join/claim", { lookup, token: joinedToken }), 201)).json()) as { space: string; slot: string };
      second = { space: claimed.space, slot: claimed.slot, token: joinedToken, authorization: `Bearer ${claimed.space}.${claimed.slot}.${joinedToken}` };
    });
    await cost("PUT /label", () => ok(world.fetch(`${world.origin}/v1/sync/label`, { method: "PUT", headers: { authorization: second.authorization }, body: JSON.stringify({ label: newSealedLabel() }) }), 204));

    const pathId = newPathId();
    const putNew = await cost("PUT /files/:id, a new file", () => ok(put(first, pathId), 200));
    const putAgain = await cost("PUT /files/:id, a file replaced", () => ok(put(first, pathId, 2), 200));
    await cost("GET /files/:id", () => ok(world.fetch(`${world.origin}/v1/sync/files/${pathId}`, { headers: { authorization: second.authorization } }), 200));
    let etag = "";
    await cost("GET /files (changed, 1 file)", async () => (etag = (await ok(listFiles(world.fetch, world.origin, second), 200)).headers.get("etag") ?? ""));
    const notModified = await cost("GET /files (304)", () => ok(listFiles(world.fetch, world.origin, second, etag), 304));

    // The claim reads its own file row by key: in a space of 30 files it reads what it reads in a space of one.
    for (let i = 0; i < 28; i++) await ok(put(second, newPathId()), 200);
    const putAmongMany = await cost("PUT /files/:id, a new file among 30", () => ok(put(first, newPathId()), 200));
    await cost("GET /files (changed, 31 files)", () => ok(listFiles(world.fetch, world.origin, second), 200));

    // Two days later (R2 stamps the real time, up to a day ahead of the world's: the sweep below then sees these objects past
    // its hour whenever the run starts): the device's first request of the day writes its last-seen day, once.
    world.advance(2 * 86_400_000);
    let dayEtag = "";
    const firstOfDay = await cost("GET /files (200: changed since its ETag), the device's first request of a day", async () => (dayEtag = (await ok(listFiles(world.fetch, world.origin, second, etag), 200)).headers.get("etag") ?? ""));
    const later = await cost("GET /files (304), later that day", () => ok(listFiles(world.fetch, world.origin, second, dayEtag), 304));

    // The janitor and the sweep: an abandoned first claim released, then runs that find nothing.
    const held = heldBody(sealedBytes(1), 10);
    const abandoned = newPathId();
    const upload = putFile(world.fetch, world.origin, first, abandoned, held.stream, 29 + 4096).catch(() => null);
    for (let tries = 0; tries < 100 && (await world.rows("SELECT 1 FROM relay_file WHERE path = ?1", abandoned)).length === 0; tries++) await new Promise((resolve) => setTimeout(resolve, 20));
    world.advance(11 * 60_000);
    await cost("cron hourly: one abandoned claim, then the sweep's first pass (1 page)", () => world.cron(false));
    held.fail();
    await upload;
    await cost("cron hourly: nothing to do (no sweep due)", () => world.cron(false));
    // A join that ran out: the janitor clears it, writing its space row (janitor.ts › `JOINS`: 2 if D1 counts the partial index).
    await ok(post("/v1/sync/join", { lookup: newToken(), blob: newToken() }, first), 201);
    world.advance(11 * 60_000);
    const joinCleared = await cost("cron hourly: an expired join cleared", () => world.cron(false));
    const idle = await cost("cron hourly: nothing to do, right after", () => world.cron(false));
    await cost("cron daily: nothing to do", () => world.cron(true));
    const flush = await cost("the day row's flush", () => world.flush());

    await cost("DELETE /devices/:slot", () => ok(world.fetch(`${world.origin}/v1/sync/devices/${second.slot}`, { method: "DELETE", headers: { authorization: first.authorization } }), 204));
    await cost("DELETE /space (31 files)", () => ok(world.fetch(`${world.origin}/v1/sync/space`, { method: "DELETE", headers: { authorization: first.authorization } }), 204));
    console.log(`relay rows per route (Miniflare D1 meta):\n${Object.entries(table).map(([what, spent]) => `${what}: ${spent.statements} statements, ${spent.read} read, ${spent.written} written`).join("\n")}`);

    // The PUT: the claim (space, device, totals and file rows, the partial index's entry) and the confirm (file and space
    // rows, the index entry out) as D1 counts them.
    expect([putNew.written, putAgain.written]).toEqual([PUT_ROWS_WRITTEN, PUT_ROWS_WRITTEN]);
    expect(putAmongMany.read).toBe(putNew.read);
    expect(later).toEqual({ statements: 1, read: 2, written: 0 });
    // Its last-seen day, the last day's batch into that day's row, and the new day's first flush (5 minutes since the last).
    expect(firstOfDay.written).toBe(3);
    expect(flush.written).toBe(1);
    expect(joinCleared.written - idle.written).toBe(JOIN_ROWS_WRITTEN);
    expect(table["POST /challenge"]).toEqual({ statements: 0, read: 0, written: 0 });
    // The space, its device, its day's creation and its challenge's mark.
    expect(table["POST /space"]?.written).toBe(4);
    expect(notModified).toEqual({ statements: 1, read: 2, written: 0 });
  }, 120_000);
});

describe("the open gate's rows in D1", () => {
  it("costs a creation through open one row more (its pool's count), a mark that ran out one more, an attested join that upgrades two more than another, a refusal by the pool none", async () => {
    // The marks the test before left ran out: this creation clears them.
    await openSpace(world.fetch, world.origin);
    const plain = await cost("POST /space through open (with its challenge)", () => openSpace(world.fetch, world.origin));
    world.advance(5 * 60_000 + 1);
    // The day row's flush, due after those 5 minutes, goes first so it isn't counted below.
    await world.flush();
    const clearing = await cost("POST /space through open, a mark that ran out cleared", () => openSpace(world.fetch, world.origin));
    const member = await openSpace(world.fetch, world.origin);
    const claim = async (attested: boolean) => {
      const lookup = newToken();
      await ok(post("/v1/sync/join", { lookup, blob: newToken() }, member), 201);
      const token = newToken();
      const attestation = attested ? await joinAttestation(world.fetch, world.origin, token) : undefined;
      return cost(`POST /join/claim${attested ? ", attested: the open space upgraded" : ""}`, () => ok(post("/v1/sync/join/claim", { lookup, token, ...(attestation ? { attestation } : {}) }), 201));
    };
    const unattested = await claim(false);
    const upgraded = await claim(true);
    await world.rows("UPDATE relay_totals SET open_spaces = 200 WHERE id = 1");
    const refused = await cost("POST /space through open, the pool used", async () => expect(openSpace(world.fetch, world.origin)).rejects.toThrow("503"));
    await world.rows("UPDATE relay_totals SET open_spaces = (SELECT count(*) FROM relay_space WHERE class = 'open') WHERE id = 1");
    console.log(`open gate rows (Miniflare D1 meta):\n${["POST /space through open (with its challenge)", "POST /space through open, a mark that ran out cleared", "POST /join/claim", "POST /join/claim, attested: the open space upgraded", "POST /space through open, the pool used"].map((what) => `${what}: ${JSON.stringify(table[what])}`).join("\n")}`);
    // The space, its device, its day's creation, its challenge's mark and the pool's count of open spaces standing; the two
    // marks of the creations 5 minutes before, deleted. The upgrade: the pool's count and the attestation's mark.
    expect([plain.written, clearing.written]).toEqual([5, 7]);
    expect(upgraded.written - unattested.written).toBe(2);
    expect(refused.written).toBe(0);
  }, 120_000);
});

/** What a PUT writes, measured: pinned so a change that writes more is seen and weighed (docs/relay.md › Rows). */
const PUT_ROWS_WRITTEN = 7;
/** What clearing an expired join writes: its space row (janitor.ts › `JOINS` allows for 2, the partial index's entry as well). */
const JOIN_ROWS_WRITTEN = 1;
