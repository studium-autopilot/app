/**
 * The relay's contract over HTTP: run against the fake (`fake.test.ts`) and against the Worker with Miniflare (`apps/connector`).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  heldBody,
  inviteSpace,
  joinSpace,
  listFiles,
  listing,
  newPathId,
  newToken,
  putFile,
  sealedBytes,
  type Fetch,
  type Member,
} from "./client";

export interface ContractTarget {
  fetch: Fetch;
  origin: string;
  invite: string;
  settled(): Promise<void>;
  dispose?(): Promise<void>;
}

export function relayContract(name: string, start: () => Promise<ContractTarget>): void {
  describe(`the relay's contract: ${name}`, () => {
    let target: ContractTarget;
    beforeAll(async () => void (target = await start()), 120_000);
    afterAll(() => target?.dispose?.());

    const json = async (response: Response) => ({
      status: response.status,
      body: (await response.json()) as Record<string, unknown>,
    });
    const space = () => inviteSpace(target.fetch, target.origin, target.invite);
    const put = (member: Member, pathId: string, bytes: Uint8Array) =>
      putFile(target.fetch, target.origin, member, pathId, bytes, bytes.length);

    it("creates a space once per challenge, handles PUT/GET/304, join/removal, and space deletion", async () => {
      const challenge = (
        (await (
          await target.fetch(`${target.origin}/v1/sync/challenge`, {
            method: "POST",
            body: JSON.stringify({ kind: "invite" }),
          })
        ).json()) as { challenge: string }
      ).challenge;
      const create = () =>
        target.fetch(`${target.origin}/v1/sync/space`, {
          method: "POST",
          body: JSON.stringify({ challenge, token: newToken(), proof: { kind: "invite", invite: target.invite } }),
        });
      expect((await create()).status).toBe(201);
      expect(await json(await create())).toEqual({ status: 409, body: { error: "challenge_used" } });

      const first = await space();
      const pathId = newPathId();
      const bytes = sealedBytes(2);
      const answer = (await (await put(first, pathId, bytes)).json()) as { version: number; list_seq: number };
      const after = await listing(target.fetch, target.origin, first);
      expect(after.etag).toBe(`"${answer.list_seq}"`);
      expect((await listFiles(target.fetch, target.origin, first, after.etag)).status).toBe(304);
      const got = await target.fetch(`${target.origin}/v1/sync/files/${pathId}`, {
        headers: { authorization: first.authorization },
      });
      expect([got.status, got.headers.get("etag"), new Uint8Array(await got.arrayBuffer())]).toEqual([
        200,
        `"${answer.version}"`,
        bytes,
      ]);

      const second = await joinSpace(target.fetch, target.origin, first);
      expect(
        (
          await target.fetch(`${target.origin}/v1/sync/devices/${second.slot}`, {
            method: "DELETE",
            headers: { authorization: first.authorization },
          })
        ).status,
      ).toBe(204);
      expect(await json(await listFiles(target.fetch, target.origin, second))).toEqual({
        status: 401,
        body: { error: "removed" },
      });

      expect(
        (
          await target.fetch(`${target.origin}/v1/sync/space`, {
            method: "DELETE",
            headers: { authorization: first.authorization },
          })
        ).status,
      ).toBe(204);
      expect(await json(await listFiles(target.fetch, target.origin, first))).toEqual({
        status: 401,
        body: { error: "removed" },
      });
    });

    it("refuses concurrent PUT with 409 busy, invalid inputs and browser origins before storing", async () => {
      const member = await space();
      const pathId = newPathId();
      const bytes = sealedBytes(2);
      const held = heldBody(bytes, 100);
      const first = putFile(target.fetch, target.origin, member, pathId, held.stream, bytes.length);
      expect(await Promise.race([held.taken.then(() => "reading"), first.then((a) => `answered ${a.status}`)])).toBe(
        "reading",
      );
      expect(await json(await put(member, pathId, sealedBytes(1)))).toEqual({ status: 409, body: { error: "busy" } });
      held.release();
      expect((await first).status).toBe(200);

      const bad = async (init: RequestInit & { path?: string }) =>
        (await json(await target.fetch(`${target.origin}${init.path ?? `/v1/sync/files/${newPathId()}`}`, init))).body
          .error;
      const headers = { authorization: member.authorization, "x-relay-name": "x" };
      expect(
        await bad({ method: "PUT", headers: { ...headers, "content-length": "100" }, body: new Uint8Array(100) }),
      ).toBe("invalid_length");
      expect(await bad({ method: "PUT", path: "/v1/sync/files/not-a-path-id", headers, body: sealedBytes(1) })).toBe(
        "invalid_path",
      );
      expect(
        await bad({
          method: "GET",
          path: "/v1/sync/files",
          headers: { authorization: member.authorization, origin: "https://example.org" },
        }),
      ).toBe("forbidden");
    });
  });
}
