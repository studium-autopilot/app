/**
 * The relay's channels as the preload calls them, answered by the main process's handlers (`ipc.ts`) over `mainRelay.ts`, its vault
 * and its HTTP pinned to the relay's address, against the relay's HTTP-level fake (the server itself, held to the Worker by the
 * contract test). A phone in the same space runs the app's own relay backend and setup steps, and gives the PC its code. The app's
 * sync through these channels: `native/desktopRelay.test.ts`; the store's join and device list over them: `native/desktopRelayKeeper.test.ts`.
 */
import { noCreation, sendLabel } from "@studium-autopilot/relay";
import { beforeEach, describe, expect, it } from "vitest";
import { relayKeeper, storeFailureName } from "../../../../mobile/src/services/relay/keeper";
import { memorySecretStore } from "../../../../mobile/src/native/credentials";
import { desktopRelay } from "../../../../mobile/src/native/desktopRelay";
import { desktopSecrets } from "../../../../mobile/src/native/desktopSecrets";
import { relayHttp } from "../../../../mobile/src/native/relayHttp";
import { relayKeychain } from "../../../../mobile/src/services/relay/keychain";
import { RELAY_ORIGIN } from "../../../../mobile/src/services/relay/relayBackend";
import { holdsSecret, tokenSecrets } from "../../../../mobile/src/services/relay/testing/leaks";
import { relayPlatformForTests, relayWorld, type RelayWorld } from "../../../../mobile/src/services/relay/testing/relayWorld";
import { CHANNELS } from "../../channels";
import { createMainRelay } from "./mainRelay";
import { mainPc, memoryVault } from "./testing/mainPc";

const PHONE = "dphone0000001";
const PC = "dpc0000000001";

let world: RelayWorld;
beforeEach(async () => {
  world = await relayWorld();
});

/** A phone in the space (the first member, so it makes it) and its setup steps, which give the PC a code. */
async function phoneOf() {
  const secrets = memorySecretStore();
  const space = await world.connect(secrets);
  const http = relayHttp(world.fake.origin, world.fetch());
  const keeper = relayKeeper({ http, platform: relayPlatformForTests, secrets, clock: world.clock, creation: noCreation("unsupported"), onError: (error) => void world.errors.push(error) });
  await sendLabel({ http, platform: relayPlatformForTests }, space, "iPhone");
  const code = async () => {
    const issued = await keeper.issueCode("iPhone");
    if (issued.kind !== "code") throw new Error(`no code: ${issued.reason}`);
    return issued.code;
  };
  return { secrets, space, keeper, code, backend: world.backend(secrets) };
}

const RELAY_SECRET_NAMES = ["relay.space", "relay.standing", "relay.delete", "RELAY.space", "Relay.Space", "relay.anything"];

describe("the Windows app's relay channels", () => {
  it("return S and T on none, and a code only to issue-code: every relay channel called, the files' plain text in the answers", async () => {
    const phone = await phoneOf();
    const pc = mainPc(world);
    const typed = await phone.code();
    expect(await pc.call(CHANNELS.relayJoin, typed, "Windows-PC", false, 1)).toEqual({ kind: "joined", by: "iPhone" });
    const space = await relayKeychain(pc.vault).space();
    if (!space) throw new Error("the join kept no space");
    const backend = desktopRelay(pc.bridgeRelay);
    expect(await phone.backend.write(PHONE, "state.json", '{"v":1,"note":"Mitschrift vom Handy"}')).toMatchObject({ kind: "ok" });

    expect(await backend.availability()).toEqual({ kind: "ready", account: space.space });
    const listing = await backend.list(null);
    if (listing.kind !== "listing") throw new Error(`no listing: ${listing.kind}`);
    const file = listing.files.find((one) => one.device === PHONE);
    expect(file && (await backend.read(file, 20_000))).toEqual({ kind: "ok", text: '{"v":1,"note":"Mitschrift vom Handy"}' });
    const written = await backend.write(PC, "state.json", '{"v":1,"note":"vom PC"}');
    expect(written).toMatchObject({ kind: "ok" });
    expect(await backend.full(PC)).toBe(false);
    await backend.cleanUp?.();
    await pc.call(CHANNELS.relayFlushed);
    // The phone reads what the PC wrote.
    const phoneListing = await phone.backend.list(null);
    const fromPc = phoneListing.kind === "listing" ? phoneListing.files.find((one) => one.device === PC) : undefined;
    expect(fromPc && (await phone.backend.read(fromPc, 20_000))).toEqual({ kind: "ok", text: '{"v":1,"note":"vom PC"}' });

    const issued = (await pc.call(CHANNELS.relayIssueCode, "Windows-PC")) as { kind: string; code: string };
    expect(issued.kind).toBe("code");
    const members = (await pc.call(CHANNELS.relayMembers, null)) as { kind: string; members: { label: string | null; self: boolean }[] };
    expect(members.members.map((one) => [one.label, one.self])).toEqual([["Windows-PC", true], ["iPhone", false]]);
    expect(await pc.call(CHANNELS.relayDeletionsWaiting)).toBe(false);
    expect(await pc.call(CHANNELS.relayRemove, phone.space.slot)).toEqual({ kind: "removed", self: false });
    expect(await pc.call(CHANNELS.relayDeleteSpace)).toEqual({ kind: "ok" });
    await pc.call(CHANNELS.relayLeave);
    // A space of its own, through open: its S and T cross on no channel either.
    expect(await pc.call(CHANNELS.relayCreate, "Windows-PC", false, 1)).toEqual({ kind: "created" });
    const made = await relayKeychain(pc.vault).space();
    if (!made) throw new Error("the creation kept no space");

    const relayChannels = Object.values(CHANNELS).filter((channel) => channel.startsWith("relay:"));
    // The two the main process sends to the page carry nothing.
    const toPage: string[] = [CHANNELS.relaySyncRequest, CHANNELS.relayQuitting];
    expect(new Set(pc.answers.map((answer) => answer.channel))).toEqual(new Set(relayChannels.filter((channel) => !toPage.includes(channel))));
    const textOf = (answers: typeof pc.answers) => JSON.stringify(answers, (_key, value: unknown) => (value instanceof Uint8Array ? Array.from(value) : value));
    const text = textOf(pc.answers);
    expect(text).toContain("Mitschrift vom Handy");
    for (const held of [space, made]) {
      expect(holdsSecret(text, held.key)).toBe(false);
      for (const secret of tokenSecrets(held.token)) expect(holdsSecret(text, secret)).toBe(false);
    }
    // The code typed comes back on no channel; the one issued only on the channel that asked for it.
    const others = textOf(pc.answers.filter((answer) => answer.channel !== CHANNELS.relayIssueCode));
    for (const code of [typed, issued.code]) {
      expect(holdsSecret(others, code)).toBe(false);
      expect(holdsSecret(others, code.replace(/ /g, ""))).toBe(false);
    }
    // Every request of the main process went to the relay's one address.
    expect(pc.asked.length).toBeGreaterThan(0);
    for (const url of pc.asked) expect(url.startsWith(`${RELAY_ORIGIN}/v1/sync/`)).toBe(true);
  });

  it("take a join or a new space only with the consent the app shows, and send nothing for one without it", async () => {
    const phone = await phoneOf();
    const pc = mainPc(world);
    const typed = await phone.code();
    for (const consent of [undefined, 0, 2, "1", null]) {
      await expect(pc.call(CHANNELS.relayJoin, typed, "Windows-PC", false, consent)).rejects.toThrow(/consent/);
      await expect(pc.call(CHANNELS.relayCreate, "Windows-PC", false, consent)).rejects.toThrow(/consent/);
    }
    expect([pc.asked, pc.vault.entries.has("relay.space")]).toEqual([[], false]);
    expect(await pc.call(CHANNELS.relayJoin, typed, "Windows-PC", false, 1)).toMatchObject({ kind: "joined" });
  });

  it("obey a pause a setup step meets until its retry-after: the code screen's next poll, a code and the sync send nothing", async () => {
    const phone = await phoneOf();
    const pc = mainPc(world);
    expect(await pc.call(CHANNELS.relayJoin, await phone.code(), "Windows-PC", false, 1)).toMatchObject({ kind: "joined" });
    await world.brake(3);
    pc.asked.length = 0;
    expect(await pc.call(CHANNELS.relayMembers, null)).toEqual({ kind: "failed", reason: "paused" });
    expect(pc.asked).toHaveLength(1);
    expect(await pc.call(CHANNELS.relayMembers, null)).toEqual({ kind: "failed", reason: "paused" });
    expect(await pc.call(CHANNELS.relayIssueCode, "Windows-PC")).toEqual({ kind: "failed", reason: "paused" });
    expect(await pc.call(CHANNELS.relayAvailability)).toEqual({ kind: "unavailable", reason: "paused" });
    expect(pc.asked).toHaveLength(1);
    // The next day the brake is off and the pause over: the list goes again.
    await world.brake(0);
    world.clock.advance(25 * 60 * 60_000);
    expect(await pc.call(CHANNELS.relayMembers, null)).toMatchObject({ kind: "members" });
  });

  it("refuse every relay name on secretGet, secretSet and secretDelete, and leave the relay's items as they were", async () => {
    const pc = mainPc(world);
    await world.connect(pc.vault);
    const before = new Map(pc.vault.entries);
    for (const name of RELAY_SECRET_NAMES) {
      await expect(pc.call(CHANNELS.secretGet, name)).rejects.toThrow(/main process/);
      await expect(pc.call(CHANNELS.secretSet, name, "{}")).rejects.toThrow(/main process/);
      await expect(pc.call(CHANNELS.secretDelete, name)).rejects.toThrow(/main process/);
    }
    expect(pc.vault.entries).toEqual(before);
    // The renderer's other secrets go through as before.
    await pc.call(CHANNELS.secretSet, "uni.username", "zxabc01");
    expect(await pc.call(CHANNELS.secretGet, "uni.username")).toBe("zxabc01");
    // The renderer's own wrapper reads them as none and deletes nothing, so the app's start (`openRuntime`) runs on.
    const renderer = desktopSecrets(pc.bridgeSecrets);
    expect(await renderer.get("relay.space")).toBeNull();
    await renderer.delete("relay.space");
    await expect(renderer.set("relay.space", "{}")).rejects.toThrow();
    expect(pc.vault.entries.get("relay.space")).toBe(before.get("relay.space"));
  });

  it("never take over a space an earlier install left: with a new database its key goes and its device is deleted on the server", async () => {
    const phoneSecrets = memorySecretStore();
    await world.connect(phoneSecrets);
    const left = memoryVault();
    const space = await world.connect(left);
    const pc = mainPc(world, { vault: left, newDatabase: true });
    expect(await pc.call(CHANNELS.relayAvailability)).toEqual({ kind: "unavailable", reason: "no-key" });
    expect(left.entries.has("relay.space")).toBe(false);
    expect(await relayKeychain(left).pendingDeletions()).toEqual([{ space: space.space, slot: space.slot, token: space.token }]);
    await pc.call(CHANNELS.relayCleanUp);
    expect(pc.asked).toEqual([`${RELAY_ORIGIN}/v1/sync/devices/${space.slot}`]);
    expect(await relayKeychain(left).pendingDeletions()).toEqual([]);
    // The phone still syncs; the server no longer knows the PC's slot.
    expect((await world.backend(phoneSecrets).list(null)).kind).toBe("listing");
  });

  it("never take over an earlier install's space when the vault refuses to clear it: no call sees it, and a later call clears it", async () => {
    const left = memoryVault();
    const space = await world.connect(left);
    // The vault refuses its next writes (Windows refusing the rename while a scanner holds the file).
    let refusals = 2;
    const refusing = <A extends unknown[]>(write: (...args: A) => Promise<void>) => async (...args: A) => {
      if (refusals-- > 0) throw new Error("EPERM: operation not permitted, rename");
      return write(...args);
    };
    const flaky = { ...left, set: refusing(left.set), delete: refusing(left.delete) };
    const pc = mainPc(world, { vault: { ...flaky, entries: left.entries }, newDatabase: true });
    expect(await pc.call(CHANNELS.relayAvailability)).toEqual({ kind: "unavailable", reason: "no-key" });
    expect(await pc.relay.inSpace()).toBe(false);
    expect(await pc.call(CHANNELS.relayWrite, PC, "state.json", "{}")).toEqual({ kind: "failed" });
    expect(pc.asked).toEqual([]);
    expect(left.entries.has("relay.space")).toBe(false);
    expect(await relayKeychain(left).pendingDeletions()).toEqual([{ space: space.space, slot: space.slot, token: space.token }]);
    await pc.call(CHANNELS.relayCleanUp);
    expect(pc.asked).toEqual([`${RELAY_ORIGIN}/v1/sync/devices/${space.slot}`]);
  });

  it("take no join while an earlier install's space is still being cleared, so the clearing never takes the new space", async () => {
    const phone = await phoneOf();
    const left = memoryVault();
    const leftSpace = await world.connect(left);
    // The vault refuses to drop the old item for now (a scanner holding the file): the clearing queues its device but can't end.
    let refuse = true;
    const vault = { ...left, delete: async (key: string) => (refuse && key === "relay.space" ? Promise.reject(new Error("EPERM: operation not permitted, rename")) : left.delete(key)) };
    const pc = mainPc(world, { vault, newDatabase: true });
    const typed = await phone.code();
    expect(await pc.call(CHANNELS.relayJoin, typed, "Windows-PC", false, 1)).toEqual({ kind: "failed", reason: "broken" });
    // Leaving now would drop the old item without its deletion: it waits for the clearing.
    await pc.call(CHANNELS.relayLeave);
    expect(pc.asked).toEqual([]);
    expect((await relayKeychain(left).space())?.slot).toBe(leftSpace.slot);
    refuse = false;
    // The next call clears it first; then the join goes through, and only the old device waits to be deleted, once.
    expect(await pc.call(CHANNELS.relayJoin, typed, "Windows-PC", false, 1)).toEqual({ kind: "joined", by: "iPhone" });
    const joined = await relayKeychain(left).space();
    expect(joined && joined.slot !== leftSpace.slot && joined.space === phone.space.space).toBe(true);
    expect(await relayKeychain(left).pendingDeletions()).toEqual([{ space: leftSpace.space, slot: leftSpace.slot, token: leftSpace.token }]);
    expect(await pc.call(CHANNELS.relayAvailability)).toEqual({ kind: "ready", account: phone.space.space });
  });

  it("report a vault that refuses to keep a joined space's key through onError, and log it by its kind and code only", async () => {
    const phone = await phoneOf();
    const base = memoryVault();
    let refusal: unknown = null;
    // Windows refusing the vault's write (a scanner holding the file), its message quoting what was being written.
    const vault = {
      ...base,
      set: async (key: string, value: string) => {
        if (key !== "relay.space") return base.set(key, value);
        refusal = Object.assign(new Error(`EPERM: operation not permitted, rename (${value})`), { code: "EPERM" });
        throw refusal;
      },
    };
    const pc = mainPc(world, { vault });
    const typed = await phone.code();
    expect(await pc.call(CHANNELS.relayJoin, typed, "Windows-PC", false, 1)).toEqual({ kind: "failed", reason: "broken" });
    expect(refusal).not.toBeNull();
    expect(pc.errors).toEqual([refusal]);
    expect(base.entries.has("relay.space")).toBe(false);
    // The slot the join took is deleted again: the space lists the phone alone.
    const listed = await phone.keeper.members(null);
    expect(listed.kind === "members" && listed.members.length).toBe(1);
    // What main.ts logs names the refusal, never the item it quotes.
    expect(storeFailureName(refusal)).toBe("Error EPERM");
    expect(storeFailureName(new Error("relay.space: {secret}"))).toBe("Error");
  });

  it("count an upload as in flight until its answer, one that starts while the close waits included", async () => {
    const vault = memoryVault();
    await world.connect(vault);
    const held: (() => void)[] = [];
    const relay = createMainRelay({
      vault,
      // Every request waits until the test lets it through, then gets no answer (as offline).
      http: () => new Promise((resolve) => held.push(() => resolve(null))),
      platform: relayPlatformForTests,
      clock: world.clock,
      newDatabase: false,
      onError: (error) => void world.errors.push(error),
      log: (line) => void world.logs.push(line),
    });
    const waitFor = async (count: number) => {
      for (let i = 0; i < 200 && held.length < count; i++) await new Promise((resolve) => setTimeout(resolve, 5));
    };
    const first = relay.write(PC, "state.json", "{}");
    let done = false;
    void relay.uploadsDone().then(() => (done = true));
    await waitFor(1);
    const second = relay.write(PC, "learning-2026-11.jsonl", "");
    held.shift()?.();
    expect(await first).toEqual({ kind: "failed" });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(done).toBe(false);
    await waitFor(1);
    held.shift()?.();
    await second;
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(done).toBe(true);
  });
});
