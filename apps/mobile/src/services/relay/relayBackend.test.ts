/** The relay backend against the relay's HTTP-level fake: what goes over the wire, what the server holds, the time limits. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { base64url } from "@studium-autopilot/connector/client";
import { deriveSpaceKeys, pathIdOf, sealFile, sealName } from "@studium-autopilot/relay";
import { listing as listed, newSealedName, putFile } from "@studium-autopilot/relay/testing";
import { memorySecretStore } from "../../native/credentials";
import { relayHttp, type RelayFetch } from "../../native/relayHttp";
import { relayKeychain } from "./keychain";
import { LIST_MS, REQUEST_MS, relayBackend } from "./relayBackend";
import { holdsBytes, holdsSecret } from "./testing/leaks";
import { relayPlatformForTests as platform, relayWorld } from "./testing/relayWorld";

const PHONE = "dphone0000001";
const PAD = "dpad00000000001";
const TEXT = '{"v":1,"device":"dphone0000001","rows":[{"kind":"todo","key":"Übungsblatt 3 abgeben"}]}';

afterEach(() => void vi.useRealTimers());

async function twoDevices() {
  const world = await relayWorld();
  const [phoneSecrets, padSecrets] = [memorySecretStore(), memorySecretStore()];
  const phone = await world.connect(phoneSecrets);
  const pad = await world.connect(padSecrets);
  return { world, phone, pad, phoneBackend: world.backend(phoneSecrets), padBackend: world.backend(padSecrets) };
}

describe("over the wire", () => {
  it("seals every file and its name: the server holds no text, file name or device id, and S never leaves a device", async () => {
    const { world, phone, pad, phoneBackend, padBackend } = await twoDevices();
    expect(await phoneBackend.write(PHONE, "state.json", TEXT)).toMatchObject({ kind: "ok" });
    expect(await padBackend.write(PAD, "learning-2026-11.jsonl", '{"id":"e1"}\n')).toMatchObject({ kind: "ok" });
    const stored = [...world.fake.bucket.objects.values()].map((object) => object.bytes);
    const rows = JSON.stringify(await world.fake.rows("SELECT * FROM relay_file"));
    const plain = ["Übungsblatt", "state.json", "learning-2026-11", PHONE, PAD].map((text) =>
      new TextEncoder().encode(text),
    );
    for (const bytes of [...stored, ...world.sent.map((request) => request.body)])
      for (const text of plain) expect(holdsBytes(bytes, text)).toBe(false);
    for (const text of ["state.json", "learning", PHONE, PAD]) expect(rows.includes(text)).toBe(false);
    for (const request of world.sent) {
      const { authorization, ...rest } = request.headers;
      const words = `${request.url} ${JSON.stringify(rest)}`;
      expect(holdsSecret(words, world.key) || holdsBytes(request.body, world.key)).toBe(false);
      expect([phone.token, pad.token].some((token) => holdsSecret(words, token))).toBe(false);
      expect(authorization).toMatch(/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/);
    }
    // The pad reads the phone's file back as it was written.
    const file = (await padBackend.list(null)) as {
      kind: "listing";
      files: { device: string; name: string; version: string | null }[];
    };
    expect(file.files.map((one) => `${one.device}/${one.name}`).sort()).toEqual([
      `${PAD}/learning-2026-11.jsonl`,
      `${PHONE}/state.json`,
    ]);
    expect(
      await padBackend.read(
        file.files.find((one) => one.device === PHONE)!,
        20_000,
      ),
    ).toEqual({ kind: "ok", text: TEXT });
  });

  it("lists as of the listing's number, asks again with it, and takes the 304 as nothing changed", async () => {
    const { world, phoneBackend, padBackend } = await twoDevices();
    const written = await phoneBackend.write(PHONE, "state.json", TEXT);
    const first = await padBackend.list(null);
    expect(first).toEqual({
      kind: "listing",
      files: [{ device: PHONE, name: "state.json", version: (written as { version: string }).version }],
      complete: true,
      seq: (written as { seq: number }).seq,
      devices: 2,
      open: false,
    });
    const seq = (first as { seq: number }).seq;
    expect(await padBackend.list(seq)).toEqual({ kind: "unchanged" });
    expect(world.sent.at(-1)?.headers["if-none-match"]).toBe(`"${seq}"`);
    await phoneBackend.write(PHONE, "state.json", `${TEXT} `);
    expect(await padBackend.list(seq)).toMatchObject({ kind: "listing", seq: seq + 1 });
  });

  it("skips a listed name that doesn't open (sealed for another file, random bytes), and reads no body moved to another file", async () => {
    const { world, phone, phoneBackend, padBackend } = await twoDevices();
    await phoneBackend.write(PHONE, "state.json", TEXT);
    const keys = await deriveSpaceKeys(platform, world.key);
    if (keys.kind !== "ok") throw new Error("keys");
    const member = { ...phone, authorization: `Bearer ${phone.space}.${phone.slot}.${phone.token}` };
    const month = await pathIdOf(platform, keys.keys, PHONE, "learning-2026-11.jsonl");
    const stateName = await sealName(platform, keys.keys, { space: phone.space, device: PHONE, name: "state.json" });
    const body = await sealFile(
      platform,
      keys.keys,
      { space: phone.space, device: PHONE, name: "learning-2026-11.jsonl" },
      "{}\n",
    );
    if (month.kind !== "ok" || stateName.kind !== "sealed" || body.kind !== "sealed") throw new Error("sealing");
    // A month file listed under the state file's sealed name, and a file whose name is random bytes.
    await putFile(
      world.fake.fetch,
      world.fake.origin,
      member,
      month.pathId,
      body.bytes,
      body.bytes.length,
      stateName.sealedName,
    );
    const random = await pathIdOf(platform, keys.keys, PHONE, "learning-2026-10.jsonl");
    if (random.kind !== "ok") throw new Error("pathId");
    await putFile(
      world.fake.fetch,
      world.fake.origin,
      member,
      random.pathId,
      body.bytes,
      body.bytes.length,
      newSealedName(),
    );
    expect((await listed(world.fake.fetch, world.fake.origin, member)).body.files).toHaveLength(3);
    const listing = await padBackend.list(null);
    expect(listing.kind === "listing" && listing.files.map((one) => `${one.device}/${one.name}`)).toEqual([
      `${PHONE}/state.json`,
    ]);
    // The state file's body put at the month's key opens as neither.
    const state = await pathIdOf(platform, keys.keys, PHONE, "state.json");
    if (state.kind !== "ok") throw new Error("pathId");
    const objects = world.fake.bucket.objects;
    const keyOf = (pathId: string) => [...objects.keys()].find((key) => key.startsWith(`${phone.space}/${pathId}/`));
    const moved = objects.get(keyOf(state.pathId)!);
    objects.set(keyOf(month.pathId)!, { ...moved!, bytes: moved!.bytes });
    expect(await padBackend.read({ device: PHONE, name: "learning-2026-11.jsonl", version: "x" }, 20_000)).toEqual({
      kind: "unreadable",
    });
  });
});

describe("time limits", () => {
  it("every request ends at its limit when the relay doesn't answer: a listing offline, a read pending, an upload failed", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const secrets = memorySecretStore();
    await relayKeychain(secrets).saveSpace({
      space: "space-1",
      slot: "slot-1",
      token: base64url(new Uint8Array(32).fill(7)),
      key: new Uint8Array(32).fill(1),
    });
    let called: () => void = () => undefined;
    const lengths: number[] = [];
    const hung: RelayFetch = (_url, init) => {
      lengths.push(Number(init.headers["content-length"] ?? 0));
      called();
      return new Promise(() => undefined);
    };
    const backend = relayBackend({
      http: relayHttp("https://relay.test", hung),
      platform,
      secrets,
      clock: { now: () => 0 },
    });
    /** What `start` ends with, checked to end exactly `ms()` after its request went out (sealing comes before it). */
    const endsAfter = async <T>(start: () => Promise<T>, ms: () => number): Promise<T> => {
      const sent = new Promise<void>((resolve) => (called = resolve));
      const call = start();
      await sent;
      let done = false;
      void call.then(() => (done = true));
      await vi.advanceTimersByTimeAsync(ms() - 1);
      expect(done).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      return call;
    };
    expect(
      await endsAfter(
        () => backend.list(3),
        () => LIST_MS,
      ),
    ).toEqual({ kind: "unavailable", reason: "offline" });
    expect(
      await endsAfter(
        () => backend.read({ device: PHONE, name: "state.json", version: "1" }, 7_000),
        () => 7_000,
      ),
    ).toEqual({ kind: "pending" });
    expect(
      await endsAfter(
        () => backend.write(PHONE, "state.json", TEXT),
        () => REQUEST_MS,
      ),
    ).toEqual({ kind: "failed" });
    // A large file gets longer, as at least 100 kB/s: random text, which gzip can't shrink below 2 MB.
    const random = new Uint8Array(2_400_000);
    for (let at = 0; at < random.length; at += 65_536)
      globalThis.crypto.getRandomValues(random.subarray(at, at + 65_536));
    const large = base64url(random);
    expect(
      await endsAfter(
        () => backend.write(PHONE, "state.json", large),
        () => lengths.at(-1)! / 100,
      ),
    ).toEqual({ kind: "failed" });
    expect(lengths.at(-1)! / 100).toBeGreaterThan(REQUEST_MS);
  });
});

describe("the day's uploads", () => {
  it("are said with their day, start anew after midnight, and are forgotten with the slot they were counted for", async () => {
    const world = await relayWorld();
    const secrets = memorySecretStore();
    await world.connect(secrets);
    const backend = world.backend(secrets);
    const heard: { left: number | null; leftOn: string | null }[] = [];
    backend.onLive?.(({ left, leftOn }) => void heard.push({ left, leftOn }));
    const upload = async (text: string) => {
      expect(await backend.write(PHONE, "state.json", text)).toMatchObject({ kind: "ok" });
      return heard.at(-1)!;
    };
    const first = await upload(TEXT);
    expect((await upload(`${TEXT} `)).left).toBe(first.left! - 1);
    world.clock.advance(24 * 60 * 60_000);
    // As many left as after the first of the day before: said again, since they are another day's.
    const next = await upload(`${TEXT}  `);
    expect(next.left).toBe(first.left);
    expect(next.leftOn! > first.leftOn!).toBe(true);
    // The device comes back to the same space with a new slot, whose uploads nobody counted yet.
    await world.connect(secrets);
    await backend.list(null);
    backend.live?.(true);
    expect(heard.at(-1)).toEqual({ left: null, leftOn: null });
    backend.live?.(false);
  });
});

describe("a device an earlier install left", () => {
  it("is deleted on the server, without S; without an answer it waits for the next time", async () => {
    const { world, pad } = await twoDevices();
    const leftover = memorySecretStore();
    await world.connect(leftover);
    const keychain = relayKeychain(leftover);
    await keychain.markForDeletion();
    expect([await keychain.space(), JSON.stringify(await keychain.pendingDeletions()).includes("key")]).toEqual([
      null,
      false,
    ]);
    expect(holdsSecret((await leftover.get("relay.delete")) ?? "", world.key)).toBe(false);
    const member = { ...pad, authorization: `Bearer ${pad.space}.${pad.slot}.${pad.token}` };
    expect((await listed(world.fake.fetch, world.fake.origin, member)).body.devices).toHaveLength(3);
    let online = false;
    const backend = world.backend(leftover, () => online);
    await backend.cleanUp?.();
    expect(await keychain.pendingDeletions()).toHaveLength(1);
    online = true;
    await backend.cleanUp?.();
    expect([
      await keychain.pendingDeletions(),
      (await listed(world.fake.fetch, world.fake.origin, member)).body.devices.length,
    ]).toEqual([[], 2]);
    // Gone already is as good as deleted.
    await world.connect(leftover);
    await keychain.markForDeletion();
    const slot = JSON.parse((await leftover.get("relay.delete")) ?? "{}").devices[0].slot as string;
    await world.fake.fetch(`${world.fake.origin}/v1/sync/devices/${slot}`, {
      method: "DELETE",
      headers: { authorization: member.authorization },
    });
    await backend.cleanUp?.();
    expect(await keychain.pendingDeletions()).toEqual([]);
  });
});
