import { beforeEach, describe, expect, it, vi } from "vitest";

const platform = vi.hoisted(() => ({ OS: "ios", isPad: false }));
const desktop = vi.hoisted(() => ({ on: false }));
vi.mock("react-native", () => ({ Platform: platform }));
vi.mock("../../native/desktopPlatform", () => ({ desktopScreens: () => desktop.on }));

const { deviceWord } = await import("./deviceWord");

beforeEach(() => {
  platform.OS = "ios";
  platform.isPad = false;
  desktop.on = false;
});

describe("the device's word", () => {
  it("names an iPhone and an iPad as the Files app does", () => {
    expect(deviceWord()).toBe("iPhone");
    platform.isPad = true;
    expect(deviceWord()).toBe("iPad");
  });

  it("names Android as Android, never as an iPhone", () => {
    platform.OS = "android";
    expect(deviceWord()).toBe("Android");
  });

  it("names the Windows app's screens a PC", () => {
    platform.OS = "web";
    desktop.on = true;
    expect(deviceWord()).toBe("PC");
  });
});
