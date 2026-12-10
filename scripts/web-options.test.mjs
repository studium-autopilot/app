import { describe, expect, it } from "vitest";
import { PAGE_FLAGS, PAGE_OPTIONS, isDay, pageSettings, unmangle, unmangleSteps } from "./web-options.mjs";

const settingsOf = (options = {}, flags = {}) => pageSettings({ ...PAGE_OPTIONS, ...options }, { ...PAGE_FLAGS, ...flags });

describe("the page options", () => {
  it("reads the defaults: Heute on iPhone and iPad, the demo, no clock", () => {
    expect(settingsOf()).toEqual({
      route: "/", date: null, clock: null, viewports: ["iphone", "ipad"], textScale: null, notifications: "denied", network: null,
      connector: null, sync: null, relay: null, mirror: null, central: null, mensa: null, mail: null, demo: "normal", dark: false, noDemo: false,
      desktop: false, reminder: false, runtime: null,
    });
  });

  it("reads a day, a time and the stand-ins' starts", () => {
    const settings = settingsOf({ route: "/mensa", date: "2026-11-16", time: "9:05", viewport: "iphone", connector: "plan", "text-scale": "1.35" }, { dark: true });
    expect(settings).toMatchObject({ route: "/mensa", date: "2026-11-16", clock: ["9", "05"], viewports: ["iphone"], connector: "plan", textScale: 1.35, dark: true });
  });

  it("names the first malformed option as web-shot did", () => {
    expect(settingsOf({ route: "mensa" })).toEqual({ error: "--route must start with /: mensa" });
    expect(settingsOf({ viewport: "iphone,pixel" }).error).toMatch(/^unknown viewport pixel \(iphone, ipad, /);
    expect(settingsOf({ "text-scale": "4" })).toEqual({ error: "--text-scale takes a factor from 0.8 to 3.2: 4" });
    expect(settingsOf({ date: "2026-02-30" })).toEqual({ error: "--date takes a day YYYY-MM-DD: 2026-02-30" });
    expect(settingsOf({ time: "24:00" })).toEqual({ error: "--time takes a time HH:MM: 24:00" });
    expect(settingsOf({ notifications: "yes" })).toEqual({ error: "--notifications is granted or denied: yes" });
    expect(settingsOf({ network: "lan" })).toEqual({ error: "--network is outside, offline or slow: lan" });
    expect(settingsOf({ relay: "down" }).error).toMatch(/^--relay is empty, pad, .* or unsupported: down$/);
    expect(settingsOf({ relay: "pad" }, { "no-demo": true })).toMatchObject({ relay: "pad", noDemo: true });
    expect(settingsOf({ mirror: "down" }).error).toMatch(/^--mirror is up, offline, .* or slow: down$/);
    expect(settingsOf({ demo: "best" }).error).toMatch(/^--demo is one of normal, worst.*, edge, large, done: best$/);
    expect(settingsOf({ demo: "done" })).toMatchObject({ demo: "done" });
  });

  it("reads the scenarios: bundled central data only on the first start, the others only on the demo", () => {
    expect(settingsOf({ central: "paused", mensa: "down", mail: "slow" })).toMatchObject({ central: "paused", mensa: "down", mail: "slow" });
    expect(settingsOf({ central: "bundled" }, { "no-demo": true })).toMatchObject({ central: "bundled", noDemo: true });
    expect(settingsOf({ central: "bundled" })).toEqual({ error: "--central bundled is for the first start: add --no-demo" });
    expect(settingsOf({ mail: "empty" }, { "no-demo": true })).toEqual({ error: "--mail empty works on the demo: drop --no-demo" });
    expect(settingsOf({ central: "stale" }, { "no-demo": true })).toEqual({ error: "--central stale works on the demo: drop --no-demo" });
    expect(settingsOf({ central: "off" })).toEqual({ error: "--central is paused, stale or bundled: off" });
    expect(settingsOf({ mensa: "slow" })).toEqual({ error: "--mensa is down, broken or partial: slow" });
    expect(settingsOf({ mail: "lost" }).error).toMatch(/^--mail is slow, no-copy, fails, empty or edge: lost$/);
    expect(settingsOf({}, { "assistant-reminder": true })).toMatchObject({ reminder: true });
    expect(settingsOf({ runtime: "5" })).toMatchObject({ runtime: "5" });
    expect(settingsOf({ runtime: "a1" })).toEqual({ error: "--runtime takes an iOS runtime number: a1" });
    expect(settingsOf({ runtime: "0" })).toEqual({ error: "--runtime takes an iOS runtime number: 0" });
  });

  it("turns back the paths Git Bash rewrote, --route's and --link's, and nothing else", () => {
    const asked = [];
    const toPosix = (path) => {
      asked.push(path);
      return path.replace(/^C:\/Program Files\/Git/, "");
    };
    expect(unmangle("C:/Program Files/Git/termine", toPosix)).toBe("/termine");
    expect(unmangle("/termine", toPosix)).toBe("/termine");
    expect(unmangle("C:/Program Files/Git/x", () => null)).toBe("C:/Program Files/Git/x");
    const steps = [
      { kind: "link", value: "C:/Program Files/Git/einstellungen/daten" },
      { kind: "link", value: "/einrichtung?v=1" },
      { kind: "expect", value: "C:/Daten" },
      { kind: "tap", value: "Weiter", files: "C:/a.txt" },
    ];
    expect(unmangleSteps(steps, toPosix)).toEqual([
      { kind: "link", value: "/einstellungen/daten" },
      { kind: "link", value: "/einrichtung?v=1" },
      { kind: "expect", value: "C:/Daten" },
      { kind: "tap", value: "Weiter", files: "C:/a.txt" },
    ]);
    expect(asked).toEqual(["C:/Program Files/Git/termine", "C:/Program Files/Git/einstellungen/daten"]);
  });

  it("knows a real day", () => {
    expect(isDay("2028-02-29")).toBe(true);
    expect(isDay("2027-02-29")).toBe(false);
    expect(isDay("16.11.2026")).toBe(false);
  });
});
