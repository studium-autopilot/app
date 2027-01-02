/** The relay as release builds wire it on iPhone, iPad and Android: nothing leaves before the consent, and each starts a space. */
import { RELAY_ORIGIN } from "@studium-autopilot/bridge/relay";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { closeStores, relayStore } from "../services/relay/testing/relayStores";
import { FAKE_APP_ATTEST, relayWorld, type RelayWorld } from "../services/relay/testing/relayWorld";
import { createTestEnvironment } from "../services/testing/nodeDeps";
import { androidKeyProof } from "./androidKeyProof";
import { appAttestProof } from "./appAttestProof";
import { phoneRelay } from "./phoneRelay";
import { relayPlatform } from "./sealing";

const device = vi.hoisted(() => ({ fetch: null as ((url: string, init: never) => Promise<unknown>) | null }));
vi.mock("expo/fetch", () => ({ fetch: (url: string, init: never) => device.fetch?.(url, init) }));

/** Every live line the app opened: its address. */
let lines: string[] = [];
class Line {
  constructor(url: string) {
    lines.push(url);
  }
  send() {}
  close() {}
}

beforeEach(() => {
  lines = [];
  vi.stubGlobal("WebSocket", Line);
  vi.spyOn(console, "info").mockImplementation(() => undefined);
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});
afterEach(async () => {
  await closeStores();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const now = async () => undefined;
const PHONES = [
  ["iPhone", "attested", appAttestProof(relayPlatform, FAKE_APP_ATTEST, now)],
  // The server has `android-key` off, as production does: `open` takes over.
  [
    "Android",
    "open",
    androidKeyProof(
      relayPlatform,
      { supported: () => true, attest: async () => ({ kind: "ok", chain: ["bGVhZg=="] }) },
      now,
    ),
  ],
] as const;

async function phone(world: RelayWorld, creation: (typeof PHONES)[number][2]) {
  const env = createTestEnvironment();
  const toFake = world.fetch(() => true, env);
  device.fetch = (url, init) => toFake(url.replace(RELAY_ORIGIN, world.fake.origin), init);
  const opened = await relayStore(world, {
    env,
    relay: phoneRelay({ secrets: env.secrets, clock: world.clock, creation }),
  });
  await opened.store.actions.study.completeOnboarding({ studyStart: "WS 2025/26", track: "open" });
  return opened;
}

describe.each(PHONES)("the relay on %s", (label, spaceClass, creation) => {
  it("sends nothing and opens no line before the consent, even with a space's key in the Keychain", async () => {
    const world = await relayWorld();
    const opened = await phone(world, creation);
    // The app ended between keeping the key and switching on: only the switch stands between the student's data and the server.
    await world.connect(opened.env.secrets);
    await opened.store.actions.study.addTodo({ text: "Nur hier" });
    await opened.store.foreground();
    await vi.advanceTimersByTimeAsync(16 * 60_000);
    await opened.store.background();
    await opened.store.sync();
    expect([opened.sent(), lines]).toEqual([[], []]);
  });

  it("sets up a space once the student agreed, and its data goes sealed", async () => {
    const world = await relayWorld();
    const opened = await phone(world, creation);
    await opened.store.actions.study.addTodo({ text: "Lernzettel Statistik" });
    expect(await opened.store.actions.relay.setUpRelay(label)).toEqual({ kind: "ok" });
    await opened.store.foreground();
    await opened.store.sync();
    expect(opened.store.getSnapshot().settings.relay).toMatchObject({ on: true, devices: 1, problem: null });
    expect(await world.fake.rows("SELECT class FROM relay_space")).toEqual([{ class: spaceClass }]);
    expect(opened.sent()).toContain("PUT /v1/sync/files/:id");
    for (const { body } of world.sent) expect(new TextDecoder().decode(body)).not.toContain("Lernzettel");
  });
});
