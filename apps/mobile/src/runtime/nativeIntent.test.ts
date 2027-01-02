import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as NativeIntent from "../../app/+native-intent";
import type * as StartLink from "./startLink";

const platform = vi.hoisted(() => ({ OS: "android" }));
vi.mock("react-native", () => ({ Platform: platform }));

let redirectSystemPath: typeof NativeIntent.redirectSystemPath;
let takeStartLink: typeof StartLink.takeStartLink;
let startLinkShown: typeof StartLink.startLinkShown;
const READY = { key: "stack-root" };

beforeEach(async () => {
  platform.OS = "android";
  vi.resetModules();
  ({ redirectSystemPath } = await import("../../app/+native-intent"));
  ({ takeStartLink, startLinkShown } = await import("./startLink"));
});

describe("external links and connector approval routing", () => {
  it.each(["ios", "android"])(
    "holds a link that starts the app on %s until the root navigator is ready, and pushes one to the running app without resetting sheets",
    (os) => {
      platform.OS = os;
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
    },
  );

  it.each(["ios", "android"])(
    "passes the Obsidian plugin's old link to the router on %s, whose guard opens Heute or the first start",
    (os) => {
      platform.OS = os;
      const link = "studiumautopilot://einrichtung?von=obsidian&v=1&studiengang=ecoba-po2023&vorname=Kim";
      expect(redirectSystemPath({ path: link, initial: true })).toBe(link);
      expect(takeStartLink(READY)).toBeNull();
    },
  );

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

  it.each(["ios", "android"])(
    "never opens the approval sheet for a wrong host, a trailing query or a short token on %s",
    (os) => {
      platform.OS = os;
      const token = "Ab3_-".repeat(20);
      for (const bad of [
        `https://example.org/approve/${token}`,
        `https://mcp.studium-autopilot.de/approve/${token}?next=x`,
        "studiumautopilot://approve/short",
      ]) {
        const path = redirectSystemPath({ path: bad, initial: false });
        expect(`${path} ${takeStartLink(READY)?.join(" ")}`).not.toContain("ki-bestaetigen");
      }
    },
  );

  it("holds a page that moved as where it went", () => {
    redirectSystemPath({ path: "studiumautopilot://unterlagen/kursseite?folder=module:B180", initial: true });
    expect(takeStartLink(READY)).toEqual(["/studium", "/studium/B180"]);
  });
});
