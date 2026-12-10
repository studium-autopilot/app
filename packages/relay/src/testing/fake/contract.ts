/**
 * The relay's contract over HTTP (design D1-5): what a device may rely on, run against the fake (`fake.test.ts`) and against the
 * Worker with Miniflare's D1 and R2 (`apps/connector/src/relayContract.test.ts`). Both must give the same answers; a device's
 * tests on the fake then hold for the Worker.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { heldBody, inviteSpace, joinSpace, listFiles, listing, newPathId, newToken, putFile, sealedBytes, type Fetch, type Member } from "./client";

export interface ContractTarget {
  fetch: Fetch;
  origin: string;
  invite: string;
  /** Waits for the work the server left running after its answers (releases, deletes). */
  settled(): Promise<void>;
  dispose?(): Promise<void>;
}

export function relayContract(name: string, start: () => Promise<ContractTarget>): void {
  describe(`the relay's contract: ${name}`, () => {
    let target: ContractTarget;
    beforeAll(async () => void (target = await start()), 120_000);
    afterAll(() => target?.dispose?.());

    const json = async (response: Response) => ({ status: response.status, body: (await response.json()) as Record<string, unknown> });
    const space = () => inviteSpace(target.fetch, target.origin, target.invite);
    const put = (member: Member, pathId: string, bytes: Uint8Array) => putFile(target.fetch, target.origin, member, pathId, bytes, bytes.length);

    it("creates a space through a gate once per challenge, and lists it empty with list_seq as its ETag", async () => {
      const challenge = ((await (await target.fetch(`${target.origin}/v1/sync/challenge`, { method: "POST", body: JSON.stringify({ kind: "invite" }) })).json()) as { challenge: string }).challenge;
      const create = () =>
        target.fetch(`${target.origin}/v1/sync/space`, { method: "POST", body: JSON.stringify({ challenge, token: newToken(), proof: { kind: "invite", invite: target.invite } }) });
      expect((await create()).status).toBe(201);
      expect(await json(await create())).toEqual({ status: 409, body: { error: "challenge_used" } });
      const wrong = await target.fetch(`${target.origin}/v1/sync/space`, { method: "POST", body: JSON.stringify({ challenge, token: newToken(), proof: { kind: "invite", invite: "x" } }) });
      expect((await json(wrong)).body).toEqual({ error: "proof_refused" });
      const member = await space();
      const { etag, body } = await listing(target.fetch, target.origin, member);
      expect(body.files).toEqual([]);
      expect(body.devices).toEqual([{ slot: member.slot, label: null, seen: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) }]);
      expect(etag).toBe(`"${body.list_seq}"`);
    });

    it("answers a PUT with its version and list_seq; the listing shows the file, a 304 follows, and the body comes back under its version", async () => {
      const member = await space();
      const before = await listing(target.fetch, target.origin, member);
      const pathId = newPathId();
      const bytes = sealedBytes(2);
      const answer = (await (await put(member, pathId, bytes)).json()) as { version: number; list_seq: number };
      expect(answer.list_seq).toBe(before.body.list_seq + 1);
      const after = await listing(target.fetch, target.origin, member);
      expect(after.etag).toBe(`"${answer.list_seq}"`);
      expect(after.body.files).toEqual([{ id: pathId, name: expect.any(String), version: answer.version, size: bytes.length }]);
      expect((await listFiles(target.fetch, target.origin, member, after.etag)).status).toBe(304);
      const got = await target.fetch(`${target.origin}/v1/sync/files/${pathId}`, { headers: { authorization: member.authorization } });
      expect([got.status, got.headers.get("etag"), new Uint8Array(await got.arrayBuffer())]).toEqual([200, `"${answer.version}"`, bytes]);
    });

    it("changes the ETag for a join, a label and a removal; a removed device gets 401 removed", async () => {
      const first = await space();
      await put(first, newPathId(), sealedBytes(1));
      const etag = (await listing(target.fetch, target.origin, first)).etag;
      const second = await joinSpace(target.fetch, target.origin, first);
      const joined = await listing(target.fetch, target.origin, second);
      expect(joined.etag).not.toBe(etag);
      expect(joined.body.files).toHaveLength(1);
      expect(joined.body.devices.map((device) => device.label === null)).toEqual(expect.arrayContaining([true, false]));
      const removed = await target.fetch(`${target.origin}/v1/sync/devices/${second.slot}`, { method: "DELETE", headers: { authorization: first.authorization } });
      expect(removed.status).toBe(204);
      expect((await listFiles(target.fetch, target.origin, first, joined.etag)).status).toBe(200);
      expect(await json(await listFiles(target.fetch, target.origin, second))).toEqual({ status: 401, body: { error: "removed" } });
    });

    it("gives a second PUT of one pathId 409 busy while the first is open; the first then confirms", async () => {
      const member = await space();
      const pathId = newPathId();
      const bytes = sealedBytes(3);
      const held = heldBody(bytes, 100);
      const first = putFile(target.fetch, target.origin, member, pathId, held.stream, bytes.length);
      // Only once the server reads the first's body is its claim in: a second PUT sent sooner may claim first, under load.
      expect(await Promise.race([held.taken.then(() => "reading"), first.then((answer) => `answered ${answer.status} unread`)])).toBe("reading");
      expect(await json(await put(member, pathId, sealedBytes(1)))).toEqual({ status: 409, body: { error: "busy" } });
      held.release();
      expect((await first).status).toBe(200);
      expect((await listing(target.fetch, target.origin, member)).body.files.map((file) => file.size)).toEqual([bytes.length]);
    });

    it("keeps the file as it was when an upload fails mid-body, and the next PUT writes", async () => {
      const member = await space();
      const pathId = newPathId();
      await put(member, pathId, sealedBytes(1));
      const held = heldBody(sealedBytes(2), 50);
      const failed = putFile(target.fetch, target.origin, member, pathId, held.stream, 29 + 2 * 4096);
      await new Promise((resolve) => setTimeout(resolve, 200));
      held.fail();
      expect([400, 500]).toContain((await failed.catch(() => ({ status: 400 }) as Response)).status);
      await target.settled();
      expect((await listing(target.fetch, target.origin, member)).body.files.map((file) => file.size)).toEqual([29 + 4096]);
      expect((await put(member, pathId, sealedBytes(2))).status).toBe(200);
    });

    it("refuses what no device sends, a browser's request too, before anything is stored", async () => {
      const member = await space();
      const bad = async (init: RequestInit & { path?: string }) =>
        (await json(await target.fetch(`${target.origin}${init.path ?? `/v1/sync/files/${newPathId()}`}`, init))).body.error;
      const headers = { authorization: member.authorization, "x-relay-name": "x" };
      expect(await bad({ method: "PUT", headers: { ...headers, "content-length": "100" }, body: new Uint8Array(100) })).toBe("invalid_length");
      expect(await bad({ method: "PUT", headers: { ...headers, "content-length": String(29 + 4096 * 977) }, body: new Uint8Array(1) })).toBe("too_large");
      expect(await bad({ method: "PUT", path: "/v1/sync/files/not-a-path-id", headers, body: sealedBytes(1) })).toBe("invalid_path");
      expect(await bad({ method: "GET", path: "/v1/sync/files", headers: { authorization: `Bearer ${member.space}.${member.slot}.${newToken()}` } })).toBe("unauthorized");
      expect(await bad({ method: "GET", path: "/v1/sync/nothing" })).toBe("not_found");
      const browser = { origin: "https://example.org" };
      expect(await bad({ method: "GET", path: "/v1/sync/files", headers: { authorization: member.authorization, ...browser } })).toBe("forbidden");
      expect(await bad({ method: "POST", path: "/v1/sync/challenge", headers: browser, body: JSON.stringify({ kind: "invite" }) })).toBe("forbidden");
      expect((await listing(target.fetch, target.origin, member)).body.files).toEqual([]);
    });

    it("deletes the space for every member", async () => {
      const first = await space();
      const second = await joinSpace(target.fetch, target.origin, first);
      await put(second, newPathId(), sealedBytes(1));
      expect((await target.fetch(`${target.origin}/v1/sync/space`, { method: "DELETE", headers: { authorization: second.authorization } })).status).toBe(204);
      for (const member of [first, second]) expect(await json(await listFiles(target.fetch, target.origin, member))).toEqual({ status: 401, body: { error: "removed" } });
    });
  });
}
