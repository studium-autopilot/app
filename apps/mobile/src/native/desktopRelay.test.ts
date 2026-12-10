/**
 * The Windows app's sync through our relay: the store's `runSync` over `desktopRelay`, whose calls the Windows main process answers
 * (`apps/desktop/src/main/relay/mainRelay.ts` with its own vault and HTTP pinned to the relay's address), each call crossing as a
 * structured clone as over IPC, against the relay's HTTP-level fake. A phone in the same space runs the app's own relay backend.
 * The PC's store reads its secrets as the Windows app's does (`desktopSecrets` over the main process's renderer secrets). The
 * channels themselves: `apps/desktop/src/main/relay/channels.test.ts`; the join and the device list: `desktopRelayKeeper.test.ts`.
 */
import { afterEach, describe, expect, it } from "vitest";
import { mainPc } from "../../../desktop/src/main/relay/testing/mainPc";
import { rendererSecrets } from "../../../desktop/src/main/store/secrets";
import { RELAY_ORIGIN } from "../services/relay/relayBackend";
import { closeDevices, heldData, relayDevice, type RelayDevice } from "../services/relay/testing/relayDevices";
import { relayWorld, type RelayWorld } from "../services/relay/testing/relayWorld";
import type { Runtime } from "../services/runtime";
import * as study from "../services/studyActions";
import { runSync, setSync } from "../services/sync/runSync";
import { closeRuntime, raceDevice } from "../services/sync/testing/hookedRuntime";
import { createTestEnvironment } from "../services/testing/nodeDeps";
import { desktopRelay } from "./desktopRelay";
import { desktopSecrets } from "./desktopSecrets";

const runtimes: Runtime[] = [];
afterEach(async () => {
  for (const rt of runtimes.splice(0)) await closeRuntime(rt);
  await closeDevices();
});

/** The Windows app in `world`'s space: its main process (vault, relay) and its store over `desktopRelay`. */
async function windowsPc(world: RelayWorld, seed: number) {
  const main = mainPc(world);
  const { vault, asked } = main;
  const env = createTestEnvironment();
  // A new install: its start clears an earlier install's secrets, the relay's included, through the renderer's secrets.
  const { rt } = await raceDevice(seed, world.clock, env, { secrets: desktopSecrets(rendererSecrets(vault, "PLACEHOLDER", async () => undefined)) });
  runtimes.push(rt);
  // As a join would put it there (the join itself: `desktopRelayKeeper.test.ts`).
  await world.connect(vault);
  await setSync(rt, "relay", { on: true });
  const backend = desktopRelay(main.bridgeRelay);
  return { rt, asked, dbPath: env.dbPath, sync: () => runSync(rt, backend, null, "relay") };
}

describe("the Windows app syncing through the relay", () => {
  it("gets the phone's rows and gives the phone its own; both end the same, and the PC asked only the relay's address", async () => {
    const world = await relayWorld();
    const phone = await relayDevice(world, 11);
    const pc = await windowsPc(world, 23);
    await study.addTodo(phone.rt, { text: "Übungsblatt 3 abgeben" });
    await phone.sync();
    await pc.sync();
    expect(pc.rt.user.todos.map((todo) => todo.text)).toEqual(["Übungsblatt 3 abgeben"]);

    await study.addTodo(pc.rt, { text: "Am PC: Klausur anmelden" });
    world.clock.advance(60_000);
    await pc.sync();
    await phone.sync();
    expect(phone.rt.user.todos.map((todo) => todo.text).sort()).toEqual(["Am PC: Klausur anmelden", "Übungsblatt 3 abgeben"]);
    expect(await heldData({ dbPath: pc.dbPath } as RelayDevice)).toEqual(await heldData(phone));
    expect(pc.asked.length).toBeGreaterThan(0);
    for (const url of pc.asked) expect(url.startsWith(`${RELAY_ORIGIN}/v1/sync/`)).toBe(true);
  });
});
