import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as StartLink from "./startLink";

let holdStartLink: typeof StartLink.holdStartLink;
let routeOfLink: typeof StartLink.routeOfLink;
let startLinkShown: typeof StartLink.startLinkShown;
let takeStartLink: typeof StartLink.takeStartLink;

// A fresh process each time: whether the app's pages have shown is the process's.
beforeEach(async () => {
  vi.resetModules();
  ({ holdStartLink, routeOfLink, startLinkShown, takeStartLink } = await import("./startLink"));
});

/** The root navigator once it has rendered: its state has a key. */
const READY = { key: "stack-root" };

describe("the page asked for at start", () => {
  it("reads a link's route with or without the scheme", () => {
    for (const link of ["studiumautopilot://studium/B180", "studiumautopilot:///studium/B180", "/studium/B180", "//studium/B180"]) {
      expect(routeOfLink(link), link).toBe("/studium/B180");
    }
    expect(routeOfLink("studiumautopilot://termine?tag=2026-11-16")).toBe("/termine?tag=2026-11-16");
  });

  it("is taken once, and a newer one replaces one not opened yet", () => {
    expect(takeStartLink(READY)).toBeNull();
    holdStartLink("studiumautopilot://termine");
    holdStartLink("/studium/B180");
    expect(takeStartLink(READY)).toEqual(["/studium", "/studium/B180"]);
    expect(takeStartLink(READY)).toBeNull();
  });

  // A8-1: pushed before the root navigator had rendered, the start's page threw ("The imperative router is unavailable before
  // the first render has finished") and the app stayed white. It waits held until the navigator has its state.
  it("stays held until the root navigator has its state, then is taken", () => {
    holdStartLink("studiumautopilot://termine/own%3Aabc");
    expect(takeStartLink(undefined)).toBeNull();
    expect(takeStartLink({})).toBeNull();
    expect(takeStartLink({ key: "" })).toBeNull();
    expect(takeStartLink(READY)).toEqual(["/termine", "/termine/own%3Aabc"]);
    expect(takeStartLink(READY)).toBeNull();
  });

  // A8-2: a link that reached the running app pushed its page too, so Back from the date led to Termine, not to the mail the
  // student was writing. A link that started the app keeps the page under the detail, as a launch route has it.
  it("opens a detail over its page before the app's pages showed, and alone once they have", () => {
    holdStartLink("studiumautopilot://termine/own%3Aabc");
    expect(takeStartLink(READY)).toEqual(["/termine", "/termine/own%3Aabc"]);
    startLinkShown();
    holdStartLink("studiumautopilot://termine/own%3Aabc");
    expect(takeStartLink(READY)).toEqual(["/termine/own%3Aabc"]);
    holdStartLink("studiumautopilot://aenderungen");
    expect(takeStartLink(READY)).toEqual(["/aenderungen"]);
  });
});
