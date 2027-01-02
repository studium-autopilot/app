import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { launchUrlArgs } from "./launchUrl";

// Android's debug start URL: what `adb shell am start -d "studiumautopilot://sa-debug?…"` hands the app.
describe("the debug start URL", () => {
  beforeEach(() => vi.stubEnv("EXPO_PUBLIC_SA_DEBUG", "1"));
  afterEach(() => vi.unstubAllEnvs());

  it("starts the demo with demo=1, and gives route, day and network", () => {
    expect(launchUrlArgs("studiumautopilot://sa-debug?demo=1")).toEqual({
      demo: true,
      route: null,
      date: null,
      network: null,
    });
    expect(
      launchUrlArgs("studiumautopilot://sa-debug?demo=1&route=%2Ftermine&date=2027-02-08&network=outside"),
    ).toEqual({
      demo: true,
      route: "/termine",
      date: "2027-02-08",
      network: "outside",
    });
  });

  it("shows the new first start with start=1 only", () => {
    expect(launchUrlArgs("studiumautopilot://sa-debug?start=1")?.start).toBe(true);
    expect(launchUrlArgs("studiumautopilot://sa-debug?start=b")?.start).toBeUndefined();
  });

  it("reads the forms expo-router hands over, without the scheme too", () => {
    for (const path of ["studiumautopilot:///sa-debug?demo=1", "/sa-debug?demo=1", "sa-debug/?demo=1"]) {
      expect(launchUrlArgs(path)?.demo, path).toBe(true);
    }
  });

  it("drops what isn't an argument: a route without its slash, a day that doesn't exist, an unknown network, broken escapes", () => {
    expect(
      launchUrlArgs("studiumautopilot://sa-debug?demo=yes&route=termine&date=2027-02-30&network=moon&x=%E0"),
    ).toEqual({
      demo: false,
      route: null,
      date: null,
      network: null,
    });
  });

  it("is no start URL for other links: a page, another host, another scheme", () => {
    for (const url of [
      null,
      "studiumautopilot://termine",
      "studiumautopilot://sa-debugger?demo=1",
      "https://sa-debug?demo=1",
      "/termine?sa-debug",
    ]) {
      expect(launchUrlArgs(url), String(url)).toBeNull();
    }
  });

  it("is none outside the debug builds", () => {
    vi.stubEnv("EXPO_PUBLIC_SA_DEBUG", "0");
    expect(launchUrlArgs("studiumautopilot://sa-debug?demo=1")).toBeNull();
  });
});
