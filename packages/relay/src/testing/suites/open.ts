/**
 * Test support: the `open` gate and its spaces (design §3b, R8). A proof of work over the challenge and T makes a space of class
 * `open`; a proof one bit short, another token's, one made for a join or a malformed one makes nothing, and one proof makes one
 * space, also after that space was deleted, until its challenge runs out and not a millisecond less, and one proof sent many
 * times at once makes and counts one space. The pool holds under races: 20 a UTC day and 200 standing, then 503 `open_full` and
 * the alert, attested creations untouched. An `open` space keeps
 * to 30 PUTs a Berlin day and 4 MB until a device joins that an attested gate takes; an unattested join, one whose attestation
 * fails, one with a proof of work, one attested over another gate's challenge, and one attestation sent again for a second
 * space change nothing, and an attested join leaves an invited space invited. The janitor deletes an `open` space alone for 24 hours or without a PUT for 14 days, never an attested
 * one by those rules, and each deletion and upgrade gives the pool its place back.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { joinClientData, spaceClientData } from "../../creation";
import { challengeOf, inviteSpace, joinAttestation, joinSpace, listFiles, newPathId, newToken, openSpace, openWork, putFile, sealedBytes, shortWork, type Member } from "../fake/client";
import { DAY_MS, MINUTE_MS, type StartWorld, type World } from "./world";

const HOUR_MS = 60 * MINUTE_MS;
/** Room for every space the suite left. */
const ROOMY = { statements: 1_000, rowsWritten: 100_000 };

export function openSuite(name: string, start: StartWorld): void {
  describe(`the open gate: ${name}`, () => {
    let world: World;
    beforeAll(async () => void (world = await start()), 120_000);
    afterAll(() => world?.dispose?.());

    const post = (path: string, body: unknown) =>
      world.fetch(`${world.origin}/v1/sync/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const answer = async (response: Response): Promise<Record<string, unknown>> => ({ status: response.status, ...((await response.json()) as Record<string, unknown>) });
    const open = () => openSpace(world.fetch, world.origin);
    const join = (member: Member, attest?: true | ((token: string) => Promise<unknown>)) => joinSpace(world.fetch, world.origin, member, attest);
    const put = (member: Member, bytes: Uint8Array, pathId = newPathId()) => putFile(world.fetch, world.origin, member, pathId, bytes, bytes.length);
    const classOf = async (member: Member) => (await world.rows<{ class: string }>("SELECT class FROM relay_space WHERE id = ?1", member.space))[0]?.class ?? null;
    const pool = async () => {
      const [totals] = await world.rows<{ standing: number; counted: number }>(
        "SELECT open_spaces AS standing, (SELECT count(*) FROM relay_space WHERE class = 'open') AS counted FROM relay_totals WHERE id = 1",
      );
      return totals;
    };
    /** A creation through `open` with `proof` for a fresh challenge and token. */
    const created = async (proof: (challenge: string, token: string, terms: { bits: number; parts: number }) => Promise<unknown>) => {
      const { challenge, work } = await challengeOf(world.fetch, world.origin, "open");
      const token = newToken();
      return answer(await post("space", { challenge, token, proof: await proof(challenge, token, work!) }));
    };
    const gone = async (member: Member) => (await listFiles(world.fetch, world.origin, member)).status === 401;
    const openCreations = async () => (await world.rows<{ made: number }>("SELECT open_creations AS made FROM relay_day ORDER BY day DESC LIMIT 1"))[0]?.made ?? 0;
    /** `member` opens a join and a device takes it with `token` and `attestation` as they are: the claim's status. */
    const claimWith = async (member: Member, token: string, attestation: unknown) => {
      const lookup = newToken();
      const opened = await world.fetch(`${world.origin}/v1/sync/join`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: member.authorization },
        body: JSON.stringify({ lookup, blob: newToken() }),
      });
      expect(opened.status).toBe(201);
      return (await post("join/claim", { lookup, token, attestation })).status;
    };

    it("makes an open space for a proof of work over its challenge and T; refuses one bit short, another token's, a join's or a malformed one", async () => {
      const { work } = await challengeOf(world.fetch, world.origin, "open");
      expect(work).toEqual({ bits: expect.any(Number), parts: expect.any(Number) });
      const before = await pool();
      const member = await open();
      expect(await classOf(member)).toBe("open");
      expect((await pool())?.standing).toBe((before?.standing ?? 0) + 1);
      const refused = { status: 403, error: "proof_refused" };
      expect(await created(async (challenge, token, terms) => ({ kind: "open", work: await shortWork(challenge, token, terms) }))).toEqual(refused);
      expect(await created(async (challenge, _token, terms) => ({ kind: "open", work: await openWork(challenge, newToken(), terms) }))).toEqual(refused);
      expect(await created(async (challenge, token, terms) => ({ kind: "open", work: await openWork(challenge, token, terms, joinClientData) }))).toEqual(refused);
      for (const work of ["x", [], [1.5, 2], [-1, 2], [2 ** 32, 2], null]) expect(await created(async () => ({ kind: "open", work }))).toEqual(refused);
      // One proof, one space.
      const { challenge, work: terms } = await challengeOf(world.fetch, world.origin, "open");
      const token = newToken();
      const body = { challenge, token, proof: { kind: "open", work: await openWork(challenge, token, terms!, spaceClientData) } };
      expect((await post("space", body)).status).toBe(201);
      expect(await answer(await post("space", body))).toEqual({ status: 409, error: "challenge_used" });
      expect((await pool())?.standing).toBe((before?.standing ?? 0) + 2);
    }, 120_000);

    it("makes one space of one proof, also after that space was deleted, until its challenge runs out", async () => {
      world.advance(DAY_MS);
      const { challenge, work: terms } = await challengeOf(world.fetch, world.origin, "open");
      const token = newToken();
      const body = { challenge, token, proof: { kind: "open", work: await openWork(challenge, token, terms!) } };
      const made = (await answer(await post("space", body))) as { status: number; space: string; slot: string };
      expect(made.status).toBe(201);
      const counted = await openCreations();
      const standing = (await pool())?.standing;
      const authorization = `Bearer ${made.space}.${made.slot}.${token}`;
      expect((await world.fetch(`${world.origin}/v1/sync/space`, { method: "DELETE", headers: { authorization } })).status).toBe(204);
      for (let i = 0; i < 3; i++) expect(await answer(await post("space", body))).toEqual({ status: 409, error: "challenge_used" });
      const racing = await Promise.all([post("space", body), post("space", body)]);
      expect(racing.map((one) => one.status)).toEqual([409, 409]);
      expect([await openCreations(), (await pool())?.standing]).toEqual([counted, (standing ?? 0) - 1]);
      // Its mark lasts as long as the challenge: a creation 1 ms before it runs out, which clears the marks run out, leaves it.
      world.advance(5 * MINUTE_MS - 1);
      await open();
      expect(await answer(await post("space", body))).toEqual({ status: 409, error: "challenge_used" });
      // It goes with the next creation after the challenge ran out.
      world.advance(2);
      expect(await answer(await post("space", body))).toEqual({ status: 403, error: "challenge_expired" });
      await open();
      expect(await world.rows("SELECT id FROM relay_used_challenge WHERE id = ?1", made.space)).toEqual([]);
    }, 120_000);

    it.each([5, 10, 25])("makes and counts one space of one proof sent %i times at once, the rest 409; the next proof 201", async (times) => {
      world.advance(DAY_MS);
      await open(); // the new day's row
      const counts = async () => {
        const [row] = await world.rows<{ standing: number; bytes: number; creations: number; open_creations: number; spaces: number; devices: number }>(
          `SELECT (SELECT open_spaces FROM relay_totals WHERE id = 1) AS standing, (SELECT bytes FROM relay_totals WHERE id = 1) AS bytes,
             coalesce((SELECT creations FROM relay_day ORDER BY day DESC LIMIT 1), 0) AS creations,
             coalesce((SELECT open_creations FROM relay_day ORDER BY day DESC LIMIT 1), 0) AS open_creations,
             (SELECT count(*) FROM relay_space) AS spaces, (SELECT count(*) FROM relay_device) AS devices`,
        );
        return row!;
      };
      const before = await counts();
      const { challenge, work: terms } = await challengeOf(world.fetch, world.origin, "open");
      const token = newToken();
      const body = { challenge, token, proof: { kind: "open", work: await openWork(challenge, token, terms!) } };
      const answers = await Promise.all(Array.from({ length: times }, async () => answer(await post("space", body))));
      expect(answers.map((one) => [one.status, one.error ?? null]).sort()).toEqual([[201, null], ...Array.from({ length: times - 1 }, () => [409, "challenge_used"])]);
      // The losers' batches commit (their inserts do nothing), so none of them may count the winner's space again.
      const one = { ...before, standing: before.standing + 1, open_creations: before.open_creations + 1, spaces: before.spaces + 1, devices: before.devices + 1 };
      expect(await counts()).toEqual(one);
      expect(await world.rows("SELECT id FROM relay_used_challenge WHERE id = ?1", challenge.split(".")[0]!)).toHaveLength(1);
      await open();
      expect(await counts()).toEqual({ ...one, standing: one.standing + 1, open_creations: one.open_creations + 1, spaces: one.spaces + 1, devices: one.devices + 1 });
    }, 180_000);

    it("takes 20 open spaces a UTC day, of three at once at 19 one; then open_full and the alert, an attested gate's untouched; the next day again", async () => {
      world.advance(DAY_MS);
      const [{ made } = { made: 0 }] = await world.rows<{ made: number }>("SELECT count(*) AS made FROM relay_space WHERE class = 'open'");
      for (let i = 0; i < 19; i++) await open();
      const racing = await Promise.allSettled([open(), open(), open()]);
      expect(racing.map((one) => one.status).sort()).toEqual(["fulfilled", "rejected", "rejected"]);
      const full = await created(async (challenge, token, terms) => ({ kind: "open", work: await openWork(challenge, token, terms) }));
      expect(full).toEqual({ status: 503, error: "open_full", scope: "new_devices" });
      expect(world.alerts.at(-1)).toEqual({ kind: "relay_open_pool_used", numbers: { today: 20, per_day: 20, standing: made + 20, at_once: 200 } });
      expect(await classOf(await inviteSpace(world.fetch, world.origin, world.invite))).toBe("invited");
      const [day] = await world.rows<{ creations: number; open_creations: number }>("SELECT creations, open_creations FROM relay_day ORDER BY day DESC LIMIT 1");
      expect(day).toEqual({ creations: 1, open_creations: 20 });
      world.advance(DAY_MS);
      await open();
      expect((await pool())?.standing).toBe((await pool())?.counted);
    }, 180_000);

    it("takes 200 open spaces standing, of three at once at 199 one; a deletion gives its place back", async () => {
      world.advance(DAY_MS);
      const counted = (await pool())?.counted ?? 0;
      await world.rows("UPDATE relay_totals SET open_spaces = 199 WHERE id = 1");
      try {
        const racing = await Promise.allSettled([open(), open(), open()]);
        const made = racing.flatMap((one) => (one.status === "fulfilled" ? [one.value] : []));
        expect(made).toHaveLength(1);
        expect(await created(async (challenge, token, terms) => ({ kind: "open", work: await openWork(challenge, token, terms) }))).toMatchObject({ error: "open_full" });
        const deleted = await world.fetch(`${world.origin}/v1/sync/space`, { method: "DELETE", headers: { authorization: made[0]!.authorization } });
        expect(deleted.status).toBe(204);
        expect((await pool())?.standing).toBe(199);
        await open();
        expect((await pool())?.standing).toBe(200);
      } finally {
        await world.rows("UPDATE relay_totals SET open_spaces = (SELECT count(*) FROM relay_space WHERE class = 'open') WHERE id = 1");
      }
      expect((await pool())?.counted).toBe(counted + 1);
    }, 120_000);

    it("keeps an open space to 30 PUTs a Berlin day, of three at once at 29 one, and to 4 MB, of three at once at the edge one", async () => {
      world.advance(DAY_MS);
      const first = await open();
      const second = await join(first);
      for (let i = 0; i < 29; i++) expect((await put(i % 2 === 0 ? first : second, sealedBytes(1))).status).toBe(200);
      const racing = await Promise.all([put(first, sealedBytes(1)), put(second, sealedBytes(1)), put(first, sealedBytes(1))]);
      expect(racing.map((one) => one.status).sort()).toEqual([200, 429, 429]);
      expect(await answer(await put(second, sealedBytes(1)))).toEqual({ status: 429, error: "space_puts", max: 30, open: true });
      world.advance(DAY_MS);
      // 850 blocks beside the 30 one-block files: one file of 70 blocks more fits under 4,000,000, two don't.
      expect((await put(first, sealedBytes(850))).status).toBe(200);
      const [{ bytes } = { bytes: 0 }] = await world.rows<{ bytes: number }>("SELECT bytes FROM relay_space WHERE id = ?1", first.space);
      expect(bytes + 2 * (29 + 70 * 4096)).toBeGreaterThan(4_000_000);
      expect(bytes + (29 + 70 * 4096)).toBeLessThanOrEqual(4_000_000);
      const growing = await Promise.all([put(first, sealedBytes(70)), put(second, sealedBytes(70)), put(first, sealedBytes(70))]);
      expect(growing.map((one) => one.status).sort()).toEqual([200, 507, 507]);
      expect(await answer(await put(second, sealedBytes(70)))).toEqual({ status: 507, error: "space_full", lone: false, max: 4_000_000, open: true });
      // A lone open space keeps a lone space's 1 MB.
      const lone = await open();
      expect(await answer(await put(lone, sealedBytes(250)))).toEqual({ status: 507, error: "space_full", lone: true, max: 1_000_000, open: true });
    }, 180_000);

    it("an attested join lifts its limits and gives the pool its place back; an unattested one, a refused attestation or a creation's don't", async () => {
      world.advance(DAY_MS);
      const first = await open();
      const before = (await pool())?.standing ?? 0;
      await join(first);
      await join(first, async (token) => ({ ...((await joinAttestation(world.fetch, world.origin, token)) as object), proof: { kind: "app-attest", key_id: "AAAA", object: "forged" } }));
      await join(first, (token) => joinAttestation(world.fetch, world.origin, token, spaceClientData));
      await join(first, async () => ({ challenge: "no.such.challenge", proof: { kind: "app-attest" } }));
      expect([await classOf(first), (await pool())?.standing]).toEqual(["open", before]);
      expect(((await (await listFiles(world.fetch, world.origin, first)).json()) as { open?: boolean }).open).toBe(true);
      const phone = await join(first, true);
      expect([await classOf(first), (await pool())?.standing]).toEqual(["attested", before - 1]);
      expect(((await (await listFiles(world.fetch, world.origin, first)).json()) as { open?: boolean }).open).toBeUndefined();
      for (let i = 0; i < 31; i++) expect((await put(i % 2 === 0 ? first : phone, sealedBytes(1))).status).toBe(200);
      // Attested for good: a later attested join changes nothing more.
      await join(first, true);
      expect([await classOf(first), (await pool())?.standing]).toEqual(["attested", before - 1]);
    }, 180_000);

    it("lifts no space for a join's proof of work or an attestation over another gate's challenge, one space for one attestation, and never an invited space", async () => {
      world.advance(DAY_MS);
      const first = await open();
      const second = await open();
      const before = (await pool())?.standing ?? 0;
      // Work alone, however much, never lifts the limits: a PC could otherwise lift its own space's.
      await join(first, async (token) => {
        const { challenge, work } = await challengeOf(world.fetch, world.origin, "open");
        return { challenge, proof: { kind: "open", work: await openWork(challenge, token, work!, joinClientData) } };
      });
      // A genuine attestation, but over a challenge the `open` gate was asked for.
      await join(first, (token) => joinAttestation(world.fetch, world.origin, token, joinClientData, "open"));
      expect([await classOf(first), (await pool())?.standing]).toEqual(["open", before]);
      // One attestation, sent with the same token to the joins of two spaces, lifts the first only.
      const token = newToken();
      const attestation = await joinAttestation(world.fetch, world.origin, token);
      expect([await claimWith(first, token, attestation), await claimWith(second, token, attestation)]).toEqual([201, 201]);
      expect([await classOf(first), await classOf(second), (await pool())?.standing]).toEqual(["attested", "open", before - 1]);
      const invited = await inviteSpace(world.fetch, world.origin, world.invite);
      await join(invited, true);
      expect([await classOf(invited), (await pool())?.standing]).toEqual(["invited", before - 1]);
    }, 180_000);

    it("deletes an open space alone for 24 hours, not before, and one whose last PUT was more than 14 Berlin days ago; never another class by those rules", async () => {
      world.advance(DAY_MS);
      await world.cron(true, ROOMY);
      const alone = await open();
      const invited = await inviteSpace(world.fetch, world.origin, world.invite);
      const pair = await inviteSpace(world.fetch, world.origin, world.invite);
      await join(pair);
      const idle = await open();
      await join(idle);
      const busy = await open();
      const busyJoined = await join(busy);
      const left = await open();
      const leaving = await join(left);
      world.advance(12 * HOUR_MS);
      // The second device leaves: its space is alone from now on.
      expect((await world.fetch(`${world.origin}/v1/sync/devices/${leaving.slot}`, { method: "DELETE", headers: { authorization: leaving.authorization } })).status).toBe(204);
      world.advance(12 * HOUR_MS - MINUTE_MS);
      await world.cron(false, ROOMY);
      expect(await Promise.all([alone, invited, left].map(gone))).toEqual([false, false, false]);
      world.advance(2 * MINUTE_MS);
      const ran = await world.cron(false, ROOMY);
      expect(ran.janitor.open).toBeGreaterThanOrEqual(1);
      expect(await Promise.all([alone, invited, left].map(gone))).toEqual([true, false, false]);
      world.advance(12 * HOUR_MS);
      await world.cron(false, ROOMY);
      expect(await gone(left)).toBe(true);
      // 13 days after their creation `busy` uploads once; on the 14th day both stand, on the 15th `idle` goes.
      world.advance(12 * DAY_MS - 12 * HOUR_MS);
      expect((await put(busyJoined, sealedBytes(1))).status).toBe(200);
      await world.cron(true, ROOMY);
      world.advance(DAY_MS);
      await world.cron(true, ROOMY);
      expect(await Promise.all([idle, busy, pair].map(gone))).toEqual([false, false, false]);
      world.advance(DAY_MS);
      await world.cron(true, ROOMY);
      expect(await Promise.all([idle, busy, pair].map(gone))).toEqual([true, false, false]);
      expect((await pool())?.standing).toBe((await pool())?.counted);
    }, 180_000);
  });
}
