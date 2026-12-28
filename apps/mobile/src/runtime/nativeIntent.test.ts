import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as NativeIntent from "../../app/+native-intent";
import type * as Navigation from "./navigation";
import type * as NotionReturn from "./notionReturn";
import type * as StartLink from "./startLink";

const platform = vi.hoisted(() => ({ OS: "android" }));
vi.mock("react-native", () => ({ Platform: platform }));
/** The running app: Termine open, over it a half-written mail. */
const root = vi.hoisted(() => ({
  routes: [
    { name: "(seiten)", state: { key: "tabs", index: 1, routes: [{ name: "(heute)" }, { name: "(termine)" }] } },
    { name: "mail-neu" },
  ],
}));
vi.mock("expo-router", () => ({ router: {}, useNavigationContainerRef: () => ({ getRootState: () => root }) }));
vi.mock("react", async (real) => ({ ...(await real<object>()), useEffect: (run: () => void) => run() }));

let redirectSystemPath: typeof NativeIntent.redirectSystemPath;
let takeStartLink: typeof StartLink.takeStartLink;
let startLinkShown: typeof StartLink.startLinkShown;
let notionReturn: typeof NotionReturn;
let useTabMoves: typeof Navigation.useTabMoves;
const READY = { key: "stack-root" };

beforeEach(async () => {
  platform.OS = "android";
  vi.resetModules();
  ({ redirectSystemPath } = await import("../../app/+native-intent"));
  ({ takeStartLink, startLinkShown } = await import("./startLink"));
  ({ useTabMoves } = await import("./navigation"));
  notionReturn = await import("./notionReturn");
});

describe("external links and connector approval routing", () => {
  it("holds Android cold-start links until the root navigator is ready, and pushes running links without resetting sheets", () => {
    expect(redirectSystemPath({ path: "studiumautopilot://studium/B180", initial: true })).toBe("/");
    expect(takeStartLink(undefined)).toBeNull();
    expect(takeStartLink({ key: "" })).toBeNull();
    expect(takeStartLink(READY)).toEqual({ href: "/(studium)/studium/B180", withAnchor: true });
    expect(takeStartLink(READY)).toBeNull();

    startLinkShown();
    expect(redirectSystemPath({ path: "studiumautopilot://termine/own%3Aabc", initial: false })).toBe("");
    expect(takeStartLink(READY)).toEqual({ href: "/termine/own%3Aabc", withAnchor: false });
    expect(redirectSystemPath({ path: "studiumautopilot://stundenplan", initial: false })).toBe("");
    expect(takeStartLink(READY)?.href).toBe("/(heute)");
  });

  it("passes Obsidian onboarding links straight to the router on Android", () => {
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
      expect(takeStartLink(READY)?.href).toBe(`/ki-bestaetigen?anfrage=${token}`);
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

  it("opens non-approval links directly on iOS: at the start in the page's own tab, later in the open one", () => {
    platform.OS = "ios";
    expect(redirectSystemPath({ path: "studiumautopilot://studium/B180", initial: false })).toBe(
      "studiumautopilot://studium/B180",
    );
    // With a sheet over the pages the router would open it in Heute's tab.
    useTabMoves();
    expect(redirectSystemPath({ path: "studiumautopilot://studium/B180", initial: false })).toBe(
      "/(termine)/studium/B180",
    );
    expect(redirectSystemPath({ path: "studiumautopilot://stundenplan", initial: false })).toBe("/(heute)");
    expect(
      redirectSystemPath({ path: "studiumautopilot://unterlagen/kursseite?folder=module:B180", initial: true }),
    ).toBe("/(studium)/studium/B180");
    const setup = "studiumautopilot://einrichtung?von=obsidian&v=1";
    expect(redirectSystemPath({ path: setup, initial: true })).toBe(setup);
    expect(takeStartLink(READY)).toBeNull();
  });
});

describe("the way back from Notion's sign-in", () => {
  const ticket = "Ab3_-".repeat(20);
  const challenge = "Cd4-_".repeat(9).slice(0, 43);
  const link = `studiumautopilot://notion?ticket=${ticket}&c=${challenge}`;
  const answer = { kind: "ticket", ticket, challenge };

  it.each(["ios", "android"])("hands the open page its answer and moves nothing on %s", (os) => {
    platform.OS = os;
    const closed = notionReturn.notionPageOpen();
    expect(redirectSystemPath({ path: link, initial: false })).toBe("");
    expect(takeStartLink(READY)).toBeNull();
    expect(notionReturn.takeNotionReturn()).toEqual(answer);
    expect(notionReturn.takeNotionReturn()).toBeNull();
    closed();
  });

  it.each(["ios", "android"])("opens the page where the app was ended meanwhile on %s", (os) => {
    platform.OS = os;
    expect(redirectSystemPath({ path: link, initial: true })).toBe("/");
    expect(takeStartLink(READY)?.href).toContain("/einstellungen/notion");
    expect(notionReturn.takeNotionReturn()).toEqual(answer);
  });

  it("knows a refusal, and takes no link without a whole answer", () => {
    platform.OS = "ios";
    redirectSystemPath({ path: "studiumautopilot://notion?denied=1", initial: false });
    expect(notionReturn.takeNotionReturn()).toEqual({ kind: "denied" });
    redirectSystemPath({ path: `studiumautopilot://notion?ticket=${ticket}`, initial: false });
    expect(notionReturn.takeNotionReturn()).toBeNull();
  });
});
