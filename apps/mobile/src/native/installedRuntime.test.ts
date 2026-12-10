import { afterEach, describe, expect, it, vi } from "vitest";

// The binary's own values: the platform React Native reports and the runtime expo-updates embedded.
const binary = vi.hoisted(() => ({ os: "ios", runtime: "5" as string | null }));
vi.mock("react-native", () => ({ Platform: { get OS() { return binary.os; } } }));
vi.mock("expo-updates", () => ({ get runtimeVersion() { return binary.runtime; } }));

const { installedRuntime } = await import("./installedRuntime");

afterEach(() => {
  binary.os = "ios";
  binary.runtime = "5";
});

describe("the binary's runtime", () => {
  it("is the platform and the runtime expo-updates embedded", () => {
    expect(installedRuntime()).toEqual({ os: "ios", runtime: "5" });
    binary.os = "android";
    binary.runtime = "a1";
    expect(installedRuntime()).toEqual({ os: "android", runtime: "a1" });
  });

  it("is none where expo-updates has none", () => {
    binary.runtime = null;
    expect(installedRuntime()).toEqual({ os: "ios", runtime: null });
  });
});
