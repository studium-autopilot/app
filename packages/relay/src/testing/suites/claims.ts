/**
 * Test support: claim → R2 → confirm under every failure path of design §3: a list between claim and confirm, a body past its
 * deadline, the trickle race, a disconnect mid-upload, a takeover, and a refused PUT. After each, R2 holds exactly the objects
 * the rows own.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { heldBody, inviteSpace, joinSpace, listFiles, listing, newPathId, putFile, sealedBytes, type Member } from "../fake/client";
import { MINUTE_MS, type StartWorld, type World } from "./world";

export function claimSuite(name: string, start: StartWorld): void {
  describe(`claim → R2 → confirm: ${name}`, () => {
    let world: World;
    beforeAll(async () => void (world = await start()), 120_000);
    afterAll(() => world?.dispose?.());

    const pair = async (): Promise<[Member, Member]> => {
      const first = await inviteSpace(world.fetch, world.origin, world.invite);
      return [first, await joinSpace(world.fetch, world.origin, first)];
    };
    const put = (member: Member, pathId: string, bytes: Uint8Array) => putFile(world.fetch, world.origin, member, pathId, bytes, bytes.length);
    const keysOf = async (member: Member) => (await world.objects()).filter((key) => key.startsWith(`${member.space}/`));
    /** Until a held upload of a pathId without an open claim claimed it: its request reached the server. */
    const claimed = async (member: Member, pathId: string) => {
      for (let tries = 0; tries < 200; tries++) {
        const [row] = await world.rows<{ pending_seq: number | null }>("SELECT pending_seq FROM relay_file WHERE space = ?1 AND path = ?2", member.space, pathId);
        if (row?.pending_seq) return;
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      throw new Error("the upload never claimed");
    };

    it("hides a claim from a listing until its confirm, then If-None-Match with the old ETag gets the new version", async () => {
      const [member, other] = await pair();
      const pathId = newPathId();
      const bytes = sealedBytes(2);
      const held = heldBody(bytes, 10);
      const upload = putFile(world.fetch, world.origin, member, pathId, held.stream, bytes.length);
      await claimed(member, pathId);
      const during = await listing(world.fetch, world.origin, other);
      expect(during.body.files).toEqual([]);
      held.release();
      const { version } = (await (await upload).json()) as { version: number };
      const after = await listFiles(world.fetch, world.origin, other, during.etag);
      expect(after.status).toBe(200);
      expect(((await after.json()) as { files: { version: number }[] }).files.map((file) => file.version)).toEqual([version]);
    });

    it("stores no body that ends past its deadline, and releases the claim", async () => {
      const [member] = await pair();
      const pathId = newPathId();
      const bytes = sealedBytes(1);
      const held = heldBody(bytes, 10);
      const upload = putFile(world.fetch, world.origin, member, pathId, held.stream, bytes.length);
      await claimed(member, pathId);
      world.advance(5 * MINUTE_MS + 1);
      held.release();
      expect((await upload).status).toBe(400);
      await world.settled();
      expect([await keysOf(member), await world.rows("SELECT * FROM relay_file WHERE space = ?1", member.space)]).toEqual([[], []]);
    });

    it("deletes a body that still arrives past its deadline and past the janitor: the confirm finds nothing (trickle race)", async () => {
      const late = await start({ lateBodies: true });
      try {
        const member = await inviteSpace(late.fetch, late.origin, late.invite);
        const pathId = newPathId();
        const bytes = sealedBytes(1);
        const held = heldBody(bytes, 10);
        const upload = putFile(late.fetch, late.origin, member, pathId, held.stream, bytes.length);
        for (let tries = 0; tries < 100 && (await late.rows("SELECT 1 FROM relay_file WHERE space = ?1", member.space)).length === 0; tries++) {
          await new Promise((resolve) => setTimeout(resolve, 20));
        }
        late.advance(11 * MINUTE_MS);
        expect((await late.cron(false)).janitor.released).toBe(1);
        held.release();
        expect(((await (await upload).json()) as { error: string }).error).toBe("claim_lost");
        await late.settled();
        expect(await late.objects()).toEqual([]);
        expect(await late.rows("SELECT files, bytes FROM relay_space WHERE id = ?1", member.space)).toEqual([{ files: 0, bytes: 0 }]);
      } finally {
        await late.dispose?.();
      }
    });

    it("releases a claim whose client went away mid-upload; the next sync writes", async () => {
      const [member] = await pair();
      const pathId = newPathId();
      const held = heldBody(sealedBytes(1), 10);
      const upload = putFile(world.fetch, world.origin, member, pathId, held.stream, 29 + 4096).catch(() => null);
      await claimed(member, pathId);
      held.fail();
      await upload;
      await world.settled();
      expect([await keysOf(member), await world.rows("SELECT * FROM relay_file WHERE space = ?1", member.space)]).toEqual([[], []]);
      const again = await put(member, pathId, sealedBytes(1));
      expect(again.status).toBe(200);
      const { version } = (await again.json()) as { version: number };
      expect(await keysOf(member)).toEqual([`${member.space}/${pathId}/${version}`]);
    });

    it("takes over a claim whose deadline passed over a minute ago; the old upload loses", async () => {
      const [member, other] = await pair();
      const pathId = newPathId();
      const held = heldBody(sealedBytes(1), 10);
      const stale = putFile(world.fetch, world.origin, member, pathId, held.stream, 29 + 4096);
      await claimed(member, pathId);
      world.advance(5 * MINUTE_MS + 30_000);
      expect(((await (await put(other, pathId, sealedBytes(2))).json()) as { error: string }).error).toBe("busy");
      world.advance(31_000);
      const fresh = sealedBytes(2);
      const taken = (await (await put(other, pathId, fresh)).json()) as { version: number };
      held.release();
      expect((await stale).status).toBe(400);
      await world.settled();
      const got = await world.fetch(`${world.origin}/v1/sync/files/${pathId}`, { headers: { authorization: member.authorization } });
      expect([got.headers.get("etag"), new Uint8Array(await got.arrayBuffer())]).toEqual([`"${taken.version}"`, fresh]);
    });

    it("leaves R2 untouched when a PUT is refused", async () => {
      const [member] = await pair();
      const before = await keysOf(member);
      const refused = await putFile(world.fetch, world.origin, member, newPathId(), sealedBytes(1), 29 + 4096, "not-a-sealed-name");
      expect(refused.status).toBe(400);
      const held = heldBody(sealedBytes(1), 10);
      const pathId = newPathId();
      const first = putFile(world.fetch, world.origin, member, pathId, held.stream, 29 + 4096);
      await claimed(member, pathId);
      expect((await put(member, pathId, sealedBytes(1))).status).toBe(409);
      held.release();
      const { version } = (await (await first).json()) as { version: number };
      expect(await keysOf(member)).toEqual([...before, `${member.space}/${pathId}/${version}`]);
    });

    it("serves the confirmed version while a newer body waits in R2 unconfirmed, and deletes the version a confirm replaced", async () => {
      const [member, other] = await pair();
      const pathId = newPathId();
      const old = sealedBytes(1);
      const { version } = (await (await put(member, pathId, old)).json()) as { version: number };
      // An upload whose body R2 took but whose confirm never came (the Worker died between them).
      await world.plant(`${member.space}/${pathId}/${version + 1}`, sealedBytes(2));
      const got = await world.fetch(`${world.origin}/v1/sync/files/${pathId}`, { headers: { authorization: other.authorization } });
      expect([got.headers.get("etag"), new Uint8Array(await got.arrayBuffer())]).toEqual([`"${version}"`, old]);
      const fresh = sealedBytes(2);
      const next = (await (await put(member, pathId, fresh)).json()) as { version: number };
      await world.settled();
      expect((await keysOf(member)).filter((key) => key.endsWith(`/${version}`))).toEqual([]);
      const after = await world.fetch(`${world.origin}/v1/sync/files/${pathId}`, { headers: { authorization: other.authorization } });
      expect([after.headers.get("etag"), new Uint8Array(await after.arrayBuffer())]).toEqual([`"${next.version}"`, fresh]);
    });
  });
}
