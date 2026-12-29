/** Test support: core open-gate invariants (PoW verification & replay refusal, open caps & attested upgrade, 24 h lone cleanup). */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  challengeOf,
  heldBody,
  inviteSpace,
  joinAttestation,
  joinSpace,
  listFiles,
  newPathId,
  newSealedLabel,
  newToken,
  openSpace,
  openWork,
  putFile,
  sealedBytes,
  shortWork,
  type Member,
} from "../fake/client";
import { BRAKE_READ_MS, BUDGETS } from "../../server";
import { DAY_MS, MINUTE_MS, type StartWorld, type World } from "./world";

const HOUR_MS = 60 * MINUTE_MS;
const ROOMY = { statements: 1_000, rowsWritten: 100_000 };

export function openSuite(name: string, start: StartWorld): void {
  describe(`the open gate: ${name}`, () => {
    let world: World;
    beforeAll(async () => void (world = await start()), 120_000);
    afterAll(() => world?.dispose?.());

    const post = (path: string, body: unknown) =>
      world.fetch(`${world.origin}/v1/sync/${path}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
    const answer = async (response: Response) => ({
      status: response.status,
      ...((await response.json()) as Record<string, unknown>),
    });
    const classOf = async (member: Member) =>
      (await world.rows<{ class: string }>("SELECT class FROM relay_space WHERE id = ?1", member.space))[0]?.class ??
      null;
    const put = (member: Member, bytes: Uint8Array) =>
      putFile(world.fetch, world.origin, member, newPathId(), bytes, bytes.length);

    it("requires valid PoW once per challenge and refuses short or reused proofs", async () => {
      const { challenge, work } = await challengeOf(world.fetch, world.origin, "open");
      const token = newToken();
      expect(
        await answer(
          await post("space", {
            challenge,
            token,
            proof: { kind: "open", work: await shortWork(challenge, token, work!) },
          }),
        ),
      ).toEqual({ status: 403, error: "proof_refused" });

      const body = { challenge, token, proof: { kind: "open", work: await openWork(challenge, token, work!) } };
      expect((await post("space", body)).status).toBe(201);
      expect(await answer(await post("space", body))).toEqual({ status: 409, error: "challenge_used" });
    }, 120_000);

    it("holds open spaces to 30 PUTs/day until an attested join upgrades them, and deletes 24 h lone open spaces", async () => {
      world.advance(DAY_MS);
      const first = await openSpace(world.fetch, world.origin);
      expect(await classOf(first)).toBe("open");
      const second = await joinSpace(world.fetch, world.origin, first);
      // Forged attestation leaves it open.
      await joinSpace(world.fetch, world.origin, first, async (token) => ({
        ...((await joinAttestation(world.fetch, world.origin, token)) as object),
        proof: { kind: "app-attest", key_id: "AAAA", object: "forged" },
      }));
      expect(await classOf(first)).toBe("open");
      for (let i = 0; i < 30; i++) expect((await put(i % 2 === 0 ? first : second, sealedBytes(1))).status).toBe(200);
      expect(await answer(await put(second, sealedBytes(1)))).toEqual({
        status: 429,
        error: "space_puts",
        max: 30,
        open: true,
      });

      const files = (count: number) =>
        world.rows("UPDATE relay_space SET files = ?1, puts = 0 WHERE id = ?2", count, first.space);
      await files(100);
      expect(await answer(await put(first, sealedBytes(1)))).toEqual({
        status: 507,
        error: "too_many_files",
        max: 100,
        open: true,
      });

      await joinSpace(world.fetch, world.origin, first, true);
      expect(await classOf(first)).toBe("attested");
      expect((await put(first, sealedBytes(1))).status).toBe(200);

      const alone = await openSpace(world.fetch, world.origin);
      world.advance(24 * HOUR_MS + MINUTE_MS);
      await world.cron(false, ROOMY);
      expect((await listFiles(world.fetch, world.origin, alone)).status).toBe(401);
    }, 120_000);

    it("ends a deleted open space for its devices at once, asked once or often, and leaves its files to the janitor", async () => {
      world.advance(DAY_MS);
      const ended = [await openSpace(world.fetch, world.origin), await openSpace(world.fetch, world.origin)] as const;
      for (const member of ended) expect((await put(member, sealedBytes(1))).status).toBe(200);
      const [whole, last] = ended;
      const remove = (member: Member, path: string) =>
        world.fetch(`${world.origin}/v1/sync/${path}`, {
          method: "DELETE",
          headers: { authorization: member.authorization },
        });
      const seq = async () =>
        (await world.rows<{ list_seq: number }>("SELECT list_seq FROM relay_space WHERE id = ?1", whole.space))[0]!
          .list_seq;
      const before = await seq();
      const burst = await Promise.all(Array.from({ length: 5 }, () => remove(whole, "space")));
      expect(burst.map((one) => one.status)).toContain(204);
      expect(await seq()).toBe(before + 1);
      expect((await remove(last, `devices/${last.slot}`)).status).toBe(204);

      const files = async (member: Member) =>
        (await world.rows("SELECT path FROM relay_file WHERE space = ?1", member.space)).length +
        (await world.objects()).filter((key) => key.startsWith(`${member.space}/`)).length;
      for (const member of ended) {
        expect((await listFiles(world.fetch, world.origin, member)).status).toBe(401);
        expect(await files(member)).toBe(2);
      }
      await world.cron(false, ROOMY);
      for (const member of ended) {
        expect(await files(member)).toBe(0);
        expect(await world.rows("SELECT id FROM relay_space WHERE id = ?1", member.space)).toEqual([]);
      }
    }, 120_000);

    it("counts an open space's upload into the share while it runs, and an aborted one with what its release writes", async () => {
      world.advance(DAY_MS);
      const member = await openSpace(world.fetch, world.origin);
      expect((await put(member, sealedBytes(1))).status).toBe(200);
      const counts = async () => {
        await world.flush();
        const [row] = await world.rows<{ rows: number; puts: number; all: number }>(
          "SELECT d.open_rows_written AS rows, t.open_puts AS puts, t.puts AS 'all' FROM relay_day d JOIN relay_totals t ORDER BY d.day DESC LIMIT 1",
        );
        return row!;
      };
      await world.settled();
      const start = await counts();
      expect((await put(member, sealedBytes(1))).status).toBe(200);
      await world.settled();
      const whole = await counts();
      const bytes = sealedBytes(1);
      const slow = heldBody(bytes, 10);
      const upload = putFile(world.fetch, world.origin, member, newPathId(), slow.stream, bytes.length);
      await slow.taken;
      const running = await counts();
      slow.release();
      expect((await upload).status).toBe(200);
      await world.settled();
      const done = await counts();
      const cut = await putFile(world.fetch, world.origin, member, newPathId(), bytes.slice(1), bytes.length);
      expect(cut.status).toBe(400);
      await world.settled();
      const aborted = await counts();
      const steps = [start, whole, done, aborted];
      expect(steps.map((one) => one.puts - start.puts)).toEqual([0, 1, 2, 3]);
      expect(steps.map((one) => one.all - start.all)).toEqual([0, 1, 2, 3]);
      if (!world.countsRows) return;
      const one = whole.rows - start.rows;
      expect(running.rows - whole.rows).toBeGreaterThanOrEqual(4);
      expect(done.rows - whole.rows).toBe(one);
      expect(aborted.rows - done.rows).toBeGreaterThanOrEqual(one);
    }, 120_000);

    it("past the open spaces' share of the day only they wait; they may still leave, and an attested join lifts one out", async () => {
      world.advance(DAY_MS);
      const attested = await inviteSpace(world.fetch, world.origin, world.invite);
      const [stays, leaves, lifted, quits] = [
        await openSpace(world.fetch, world.origin),
        await openSpace(world.fetch, world.origin),
        await openSpace(world.fetch, world.origin),
        await openSpace(world.fetch, world.origin),
      ];
      const list = (member: Member) => listFiles(world.fetch, world.origin, member);
      const counted = async () => {
        await world.settled();
        await world.flush();
        const [row] = await world.rows<{ day: string; open_requests: number; requests: number }>(
          "SELECT day, open_requests, requests FROM relay_day ORDER BY day DESC LIMIT 1",
        );
        return row!;
      };
      expect((await put(leaves, sealedBytes(1))).status).toBe(200);
      const before = await counted();
      expect((await list(attested)).status).toBe(200);
      expect((await list(stays)).status).toBe(200);
      const after = await counted();
      expect([after.open_requests - before.open_requests, after.requests - before.requests]).toEqual([1, 2]);

      // A code issued before the share ran out can still be taken, by the phone that lifts the space.
      const lookup = newToken();
      const issued = await world.fetch(`${world.origin}/v1/sync/join`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: lifted.authorization },
        body: JSON.stringify({ lookup, blob: newSealedLabel() }),
      });
      expect(issued.status).toBe(201);
      // A burst went past the share before any isolate saw it used up, and past what turns the relay off.
      await world.rows(
        "UPDATE relay_day SET open_requests = ?1, requests = ?1, open_rows_written = ?2, rows_written = ?2 WHERE day = ?3",
        BUDGETS.requests * 2,
        BUDGETS.rowsWritten * 2,
        after.day,
      );
      world.advance(BRAKE_READ_MS);
      const waits = await list(stays);
      expect(Number(waits.headers.get("retry-after"))).toBeGreaterThan(0);
      expect(await answer(waits)).toEqual({ status: 503, error: "relay_paused" });
      expect((await put(stays, sealedBytes(1))).status).toBe(503);
      expect((await list(attested)).status).toBe(200);
      expect((await put(attested, sealedBytes(1))).status).toBe(200);
      expect(await world.rows("SELECT step FROM relay_brake")).toEqual([{ step: 0 }]);
      expect(world.alerts.filter((one) => one.kind === "relay_open_share_used")).toHaveLength(1);

      const gone = await world.fetch(`${world.origin}/v1/sync/space`, {
        method: "DELETE",
        headers: { authorization: leaves.authorization },
      });
      expect(gone.status).toBe(204);
      expect((await list(leaves)).status).toBe(401);
      // Only its own removal goes through, which it can ask for once; anything else could be asked over and over.
      const remove = async (slot: string) =>
        (
          await world.fetch(`${world.origin}/v1/sync/devices/${slot}`, {
            method: "DELETE",
            headers: { authorization: quits.authorization },
          })
        ).status;
      expect([await remove("bad"), await remove(newPathId()), await remove(quits.slot)]).toEqual([503, 503, 204]);
      expect(await remove(quits.slot)).toBe(401);
      const token = newToken();
      const attestation = await joinAttestation(world.fetch, world.origin, token);
      expect((await post("join/claim", { lookup, token, attestation })).status).toBe(201);
      expect((await list(lifted)).status).toBe(200);

      world.advance(DAY_MS);
      expect((await list(stays)).status).toBe(200);
    }, 120_000);
  });
}
