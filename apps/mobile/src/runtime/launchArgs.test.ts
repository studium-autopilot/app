import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The simulator's launch arguments: what `-saDemo <value>` puts into NSUserDefaults' argument domain.
const settings = vi.hoisted(() => ({ values: new Map<string, unknown>() }));
vi.mock("react-native", () => ({
  Platform: { OS: "ios" },
  Settings: { get: (key: string) => settings.values.get(key) },
}));

const { readLaunchArgs } = await import("./launchArgs");

describe("the device's launch arguments", () => {
  beforeEach(() => {
    vi.stubEnv("EXPO_PUBLIC_SA_DEBUG", "1");
    settings.values.clear();
  });
  afterEach(() => vi.unstubAllEnvs());

  it("start the normal demo with -saDemo 1, and no demo for the web harness's scenarios (D420)", () => {
    settings.values.set("saDemo", "1");
    expect(readLaunchArgs().demo).toBe(true);
    for (const scenario of ["edge", "worst", "worst-hebrew"]) {
      settings.values.set("saDemo", scenario);
      expect(readLaunchArgs().demo, scenario).toBe(false);
    }
  });

  it("have no place for the web harness's scenarios: -saCentral, -saMensa and -saMail change nothing (D420)", () => {
    settings.values.set("saDemo", "1");
    const plain = readLaunchArgs();
    for (const [key, value] of [
      ["saCentral", "paused"],
      ["saCentral", "bundled"],
      ["saMensa", "down"],
      ["saMail", "empty"],
    ]) {
      settings.values.set(key as string, value);
      expect(readLaunchArgs(), `${key} ${value}`).toEqual(plain);
    }
  });

  it("are none outside the screenshot builds", () => {
    vi.stubEnv("EXPO_PUBLIC_SA_DEBUG", "0");
    settings.values.set("saDemo", "1");
    expect(readLaunchArgs()).toEqual({ demo: false, route: null, date: null, network: null });
  });
});
