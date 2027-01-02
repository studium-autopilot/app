import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as NativeIntent from "../../app/+native-intent";
import type * as StartLink from "./startLink";

const platform = vi.hoisted(() => ({ OS: "android" }));
vi.mock("react-native", () => ({ Platform: platform }));
const linking = vi.hoisted(() => ({ newest: null as string | null }));
vi.mock("expo-linking", () => ({ getLinkingURL: () => linking.newest }));

let redirectSystemPath: typeof NativeIntent.redirectSystemPath;
let takeStartLink: typeof StartLink.takeStartLink;
let startLinkShown: typeof StartLink.startLinkShown;
const READY = { key: "stack-root" };

beforeEach(async () => {
  platform.OS = "android";
  linking.newest = null;
  vi.resetModules();
  ({ redirectSystemPath } = await import("../../app/+native-intent"));
  ({ takeStartLink, startLinkShown } = await import("./startLink"));
});

describe("external links and connector approval routing", () => {
  it("holds Android cold-start links until the root navigator is ready, and pushes running links without resetting sheets", () => {
    expect(redirectSystemPath({ path: "studiumautopilot://studium/B180", initial: true })).toBe("/");
    expect(takeStartLink(undefined)).toBeNull();
    expect(takeStartLink({ key: "" })).toBeNull();
    expect(takeStartLink(READY)).toEqual(["/studium", "/studium/B180"]);
    expect(takeStartLink(READY)).toBeNull();

    startLinkShown();
    expect(redirectSystemPath({ path: "studiumautopilot://termine/own%3Aabc", initial: false })).toBe("");
    expect(takeStartLink(READY)).toEqual(["/termine/own%3Aabc"]);
    expect(redirectSystemPath({ path: "studiumautopilot://stundenplan", initial: false })).toBe("");
    expect(takeStartLink(READY)).toEqual(["/"]);
  });

  it("opens the page tapped last when Android brings the app back after ending its process, and no old one from the app icon", () => {
    linking.newest = "studiumautopilot://lernplan";
    expect(redirectSystemPath({ path: "studiumautopilot://termine/own%3Aabc", initial: true })).toBe("/");
    expect(takeStartLink(READY)?.at(-1)).toBe("/lernplan");

    redirectSystemPath({ path: "studiumautopilot:///", initial: true });
    expect(takeStartLink(READY)).toEqual(["/"]);
  });

  it("passes the Obsidian plugin's old link to the router on Android, whose guard opens Heute or the first start", () => {
    const link = "studiumautopilot://einrichtung?von=obsidian&v=1&studiengang=ecoba-po2023&vorname=Kim";
    expect(redirectSystemPath({ path: link, initial: true })).toBe(link);
    expect(takeStartLink(READY)).toBeNull();
  });

  it.each(["ios", "android"])("holds valid connector approval links on %s", (os) => {
    platform.OS = os;
    const token = "Ab3_-".repeat(20);
    for (const link of [
      `https://mcp.studium-autopilot.de/approve/${token}`,
      `studiumautopilot://approve/${token}`,
      `/approve/${token}`,
    ]) {
      expect(redirectSystemPath({ path: link, initial: true })).toBe("/");
      expect(takeStartLink(READY)).toEqual([`/ki-bestaetigen?anfrage=${token}`]);
    }
  });

  it("rejects approval links on wrong hosts, with trailing queries or short tokens", () => {
    platform.OS = "ios";
    const token = "Ab3_-".repeat(20);
    for (const bad of [
      `https://example.org/approve/${token}`,
      `https://mcp.studium-autopilot.de/approve/${token}?next=x`,
      "studiumautopilot://approve/short",
    ]) {
      redirectSystemPath({ path: bad, initial: false });
      expect(takeStartLink(READY)).toBeNull();
    }
  });

  it("opens non-approval links directly on iOS", () => {
    platform.OS = "ios";
    expect(redirectSystemPath({ path: "studiumautopilot://studium/B180", initial: false })).toBe(
      "studiumautopilot://studium/B180",
    );
    expect(
      redirectSystemPath({ path: "studiumautopilot://unterlagen/kursseite?folder=module:B180", initial: true }),
    ).toBe("/studium/B180");
    const setup = "studiumautopilot://einrichtung?von=obsidian&v=1";
    expect(redirectSystemPath({ path: setup, initial: true })).toBe(setup);
    expect(takeStartLink(READY)).toBeNull();
  });
});
