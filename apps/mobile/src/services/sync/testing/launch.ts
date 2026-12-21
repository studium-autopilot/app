/**
 * Test support, imported only by tests: a device launched as the app launches it on iOS, its database opened and then
 * `adoptContainer` with the device marker of its container (docs/sync.md › A database in another container). The marker lives
 * with the container, not the database: a test environment is one container, and `eraseContainer` takes its marker away (the
 * phone erased, or a copy of the database on a new phone, which `copyDatabase` makes).
 */
import { copyFileSync } from "node:fs";
import type { Clock } from "@studium-autopilot/core";
import type { DeviceMarker } from "../../../native/documentFiles";
import { adoptContainer } from "../../documents";
import type { AppStoreDeps } from "../../runtime";
import { createTestEnvironment, type TestEnvironment } from "../../testing/nodeDeps";
import { raceDevice, type RaceDevice } from "./hookedRuntime";

interface Container {
  marked: boolean;
  /** Writing the marker fails (Application Support can't be written). */
  failing: boolean;
  /** How often a write of it was tried. */
  tries: number;
}

const containers = new WeakMap<TestEnvironment, Container>();

/** `env`'s container, without a marker until a launch writes it. */
export function container(env: TestEnvironment): Container {
  let held = containers.get(env);
  if (!held) {
    held = { marked: false, failing: false, tries: 0 };
    containers.set(env, held);
  }
  return held;
}

export function markerOf(env: TestEnvironment): DeviceMarker {
  const held = container(env);
  return {
    present: async () => held.marked,
    set: async () => {
      held.tries++;
      if (held.failing) return false;
      held.marked = true;
      return true;
    },
  };
}

/** The phone erased: its container comes back without the marker (it is excluded from backup). */
export function eraseContainer(env: TestEnvironment): void {
  containers.delete(env);
}

/** A new container (a new phone) holding a copy of `from`'s database file, as a backup restore or a transfer brings it. */
export function copyDatabase(from: string): TestEnvironment {
  const env = createTestEnvironment();
  copyFileSync(from, env.dbPath);
  return env;
}

/** A launch with a marker: the runtime, then what `appStore` does with the container before any sync. */
export async function launch(
  seed: number,
  clock: Clock,
  env: TestEnvironment = createTestEnvironment(),
  extra: Partial<AppStoreDeps> = {},
): Promise<RaceDevice> {
  const device = await raceDevice(seed, clock, env, { deviceMarker: markerOf(env), ...extra });
  await adoptContainer(device.rt);
  return device;
}
