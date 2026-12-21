/**
 * What a copy of the relay's D1 and R2, and its log, gives away (design §2 › What someone holding D1 and R2 learns): spaces,
 * counts and sizes, never a plaintext, a file name, a label, a sync device id, a token, S or a join code. Two devices go through
 * everything a device does, sealing with the package's own functions as the app will: create, label, join by a code, upload,
 * list, read, remove. Then every table, every object (as bytes, and inflated wherever gzip starts) and every log line is searched
 * for each secret in its common encodings.
 */
import { describe, expect, it } from "vitest";
import {
  deriveSpaceKeys,
  NAME_HEADER,
  newJoinCode,
  newSpaceKey,
  openJoin,
  sealFile,
  sealJoin,
  sealLabel,
  sealName,
  type FileRef,
  type SpaceKeys,
} from "@studium-autopilot/relay";
import { inviteSpace, listFiles, newToken, type Member } from "@studium-autopilot/relay/testing";
import type { D1Database } from "./d1Store";
import { base64url, dumpOf, inflatedIn, platform } from "./testing";
import { miniflareWorld } from "./testingRelay";

const TABLES = ["relay_space", "relay_device", "relay_file", "relay_totals"];
const PLAINTEXT = "Übungsblatt 3 Lagrange-Geheimnis 7781";
const DEVICES = ["d0secretphone42", "d0secretlaptop17"];
const LABELS = ["iPhone von Testi", "Windows-PC Testi"];
const NAMES = ["state.json", "learning-2026-11.jsonl"];

async function keysOf(spaceKey: Uint8Array): Promise<SpaceKeys> {
  const derived = await deriveSpaceKeys(platform, spaceKey);
  if (derived.kind !== "ok") throw new Error("S derives");
  return derived.keys;
}

describe("a copy of the relay's D1, R2 and log", () => {
  it("holds no plaintext, file name, label, device id, token, space key or join code", async () => {
    const world = await miniflareWorld();
    try {
      const call = (member: Member, path: string, init: RequestInit = {}) =>
        world.fetch(`${world.origin}${path}`, {
          ...init,
          headers: { authorization: member.authorization, ...(init.headers as Record<string, string>) },
        });
      const spaceKey = newSpaceKey(platform);
      const keys = await keysOf(spaceKey);
      const first = await inviteSpace(world.fetch, world.origin, world.invite);
      const label = async (member: Member, text: string) => {
        const sealed = await sealLabel(platform, keys, { space: member.space, slot: member.slot }, text);
        if (sealed.kind !== "sealed") throw new Error("label seals");
        expect(
          (await call(member, "/v1/sync/label", { method: "PUT", body: JSON.stringify({ label: sealed.sealedLabel }) }))
            .status,
        ).toBe(204);
        return sealed.sealedLabel;
      };
      const firstLabel = await label(first, LABELS[0] as string);

      // The second device joins by a code: the member seals S under it, the new device opens it with the code it was told.
      const code = newJoinCode(platform);
      const join = await sealJoin(platform, code, {
        space: first.space,
        spaceKey,
        slot: first.slot,
        sealedLabel: firstLabel,
      });
      if (join.kind !== "sealed") throw new Error("join seals");
      expect(
        (
          await call(first, "/v1/sync/join", {
            method: "POST",
            body: JSON.stringify({ lookup: join.lookup, blob: join.blob }),
          })
        ).status,
      ).toBe(201);
      const token = newToken();
      const claim = await world.fetch(`${world.origin}/v1/sync/join/claim`, {
        method: "POST",
        body: JSON.stringify({ lookup: join.lookup, token }),
      });
      const claimed = (await claim.json()) as { space: string; slot: string; blob: string };
      const opened = await openJoin(platform, code, claimed.blob);
      expect(opened.kind === "ok" && base64url(opened.payload.spaceKey)).toBe(base64url(spaceKey));
      const second: Member = {
        space: claimed.space,
        slot: claimed.slot,
        token,
        authorization: `Bearer ${claimed.space}.${claimed.slot}.${token}`,
      };
      await label(second, LABELS[1] as string);

      for (const [index, member] of [first, second].entries()) {
        for (const name of NAMES) {
          const ref: FileRef = { space: member.space, device: DEVICES[index] as string, name };
          const [file, sealedName] = await Promise.all([
            sealFile(platform, keys, ref, JSON.stringify({ v: 1, note: PLAINTEXT, name })),
            sealName(platform, keys, ref),
          ]);
          if (file.kind !== "sealed" || sealedName.kind !== "sealed") throw new Error("file seals");
          const put = await call(member, `/v1/sync/files/${sealedName.pathId}`, {
            method: "PUT",
            headers: { "content-length": String(file.bytes.length), [NAME_HEADER]: sealedName.sealedName },
            body: new Uint8Array(file.bytes),
          });
          expect(put.status, await put.clone().text()).toBe(200);
          await call(second, `/v1/sync/files/${sealedName.pathId}`).then((response) => response.arrayBuffer());
        }
      }
      expect((await listFiles(world.fetch, world.origin, second)).status).toBe(200);
      await world.settled();

      const stored = await world.objects();
      expect(stored).toHaveLength(4);
      const bodies: string[] = [];
      for (const key of stored) {
        const object = (await world.r2.get(key)) as unknown as { arrayBuffer(): Promise<ArrayBuffer> };
        const bytes = Buffer.from(await object.arrayBuffer());
        bodies.push(key, bytes.toString("latin1"), ...inflatedIn(bytes));
      }
      // The tables as a copy of D1 reads them (`dumpOf` asks each for all its rows).
      const copy = {
        prepare: (sql: string) => ({ all: async () => ({ results: await world.rows(sql) }) }),
      } as unknown as D1Database;
      const dump = [await dumpOf(copy, TABLES), ...bodies, ...world.logs.map((line) => JSON.stringify(line))].join(
        "\n",
      );
      const secrets = [
        PLAINTEXT,
        "Lagrange",
        ...NAMES,
        ...DEVICES,
        ...LABELS,
        first.token,
        second.token,
        base64url(spaceKey),
        code,
      ];
      for (const secret of secrets) {
        for (const form of [
          secret,
          Buffer.from(secret).toString("base64"),
          Buffer.from(secret).toString("base64url"),
          Buffer.from(secret).toString("hex"),
        ]) {
          expect(dump.includes(form), `${secret} as ${form}`).toBe(false);
        }
      }
    } finally {
      await world.dispose?.();
    }
  }, 120_000);
});
