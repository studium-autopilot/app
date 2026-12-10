import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as NativeIntent from "../../app/+native-intent";
import type * as StartLink from "./startLink";

// Which platform the link arrives on: Android's cold start lost its page (R2-3), iOS and the web keep what they did.
const platform = vi.hoisted(() => ({ OS: "android" }));
vi.mock("react-native", () => ({ Platform: platform }));

let redirectSystemPath: typeof NativeIntent.redirectSystemPath;
let takeStartLink: typeof StartLink.takeStartLink;
let startLinkShown: typeof StartLink.startLinkShown;
/** The root navigator once it has rendered. */
const READY = { key: "stack-root" };

// A fresh process each time: whether the app's pages have shown is the process's.
beforeEach(async () => {
  platform.OS = "android";
  vi.resetModules();
  ({ redirectSystemPath } = await import("../../app/+native-intent"));
  ({ takeStartLink, startLinkShown } = await import("./startLink"));
});

describe("a link from outside the app", () => {
  // R2-3: with the app stopped, `am start -d studiumautopilot://studium/B180` showed Heute: the guards sent the page to the first
  // start before the store knew the student was set up, and from there to Heute.
  it("that starts the app on Android opens Heute and holds its page for the root layout", () => {
    expect(redirectSystemPath({ path: "studiumautopilot://studium/B180", initial: true })).toBe("/");
    expect(takeStartLink(READY)).toEqual(["/studium", "/studium/B180"]);
  });

  it("that starts the app on Android to a page that moved holds where it went", () => {
    expect(redirectSystemPath({ path: "studiumautopilot://unterlagen/kursseite?folder=module:B180", initial: true })).toBe("/");
    expect(takeStartLink(READY)).toEqual(["/studium", "/studium/B180"]);
  });

  // A8-2: with the app running, a tapped notification's link went the router's own way, back to the pages, and closed the sheet
  // the student was in: Back led to Studium, and the half-written mail was gone. The root layout pushes it over that sheet instead.
  it("that reaches the running app on Android leaves the router where it is and holds its page for the root layout", () => {
    startLinkShown();
    expect(redirectSystemPath({ path: "studiumautopilot://termine/own%3Aabc", initial: false })).toBe("");
    // Its own page alone: Back from it returns to where the student was.
    expect(takeStartLink(READY)).toEqual(["/termine/own%3Aabc"]);
  });

  // A tap after Android ended the process: the router gets the restored activity's old link as the start one and the tap's as a
  // link to the running app. It opens as a start link does, so Back from the date leads to Termine, as from a cold start.
  it("that reaches the app on Android before its pages showed opens its detail over its page, as at start", () => {
    expect(redirectSystemPath({ path: "studiumautopilot://termine/own%3Aabc", initial: false })).toBe("");
    expect(takeStartLink(READY)).toEqual(["/termine", "/termine/own%3Aabc"]);
  });

  // A8-r2-1: Obsidian's "Angaben übernehmen" answers with this link while the welcome screen is open, or starts the app with it.
  // Held, it was dropped (the root layout opens nothing before the student is set up), and the setup screen never got its answers.
  it("from Obsidian to the first start on Android goes the router's way with its answers, as on iOS", () => {
    const link = "studiumautopilot://einrichtung?von=obsidian&v=1&studiengang=ecoba-po2023&vorname=Kim";
    expect(redirectSystemPath({ path: link, initial: false })).toBe(link);
    expect(redirectSystemPath({ path: link, initial: true })).toBe(link);
    expect(takeStartLink(READY)).toBeNull();
  });

  // The connector's page opens the app to approve a sign-in (docs/connector.md › Approving in the app): its sheet is behind the
  // guards on every platform, so the link is held there too, and pushed once the store knows the student is set up.
  it.each(["ios", "android"])("from the connector to approve a sign-in is held on %s, at start and while the app runs", (os) => {
    platform.OS = os;
    const token = "Ab3_-".repeat(20);
    for (const link of [`https://mcp.studium-autopilot.de/approve/${token}`, `studiumautopilot://approve/${token}`, `/approve/${token}`]) {
      expect(redirectSystemPath({ path: link, initial: true })).toBe("/");
      expect(takeStartLink(READY)).toEqual([`/ki-bestaetigen?anfrage=${token}`]);
    }
    startLinkShown();
    expect(redirectSystemPath({ path: `https://mcp.studium-autopilot.de/approve/${token}`, initial: false })).toBe("");
    expect(takeStartLink(READY)).toEqual([`/ki-bestaetigen?anfrage=${token}`]);
  });

  it("to approve on another host, or with something after the token, is no approval", () => {
    platform.OS = "ios";
    const token = "Ab3_-".repeat(20);
    for (const link of [`https://example.org/approve/${token}`, `https://mcp.studium-autopilot.de/approve/${token}?next=x`, "studiumautopilot://approve/short"]) {
      redirectSystemPath({ path: link, initial: false });
      expect(takeStartLink(READY)).toBeNull();
    }
  });

  it("while the app runs on iOS opens its page straight away, as before", () => {
    platform.OS = "ios";
    expect(redirectSystemPath({ path: "studiumautopilot://studium/B180", initial: false })).toBe("studiumautopilot://studium/B180");
    expect(takeStartLink(READY)).toBeNull();
  });

  it("on iOS opens its page straight away, at start too, as before", () => {
    platform.OS = "ios";
    expect(redirectSystemPath({ path: "studiumautopilot://studium/B180", initial: true })).toBe("studiumautopilot://studium/B180");
    expect(redirectSystemPath({ path: "studiumautopilot://unterlagen/kursseite?folder=module:B180", initial: true })).toBe("/studium/B180");
    expect(takeStartLink(READY)).toBeNull();
  });
});
