/** The sign-in pages' script: the CSP's hash is its own, it carries nothing of a request, and it does what the pages rely on. */
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { PAGE_SCRIPT, PAGE_SCRIPT_HASH } from "./pageScript";

type Listener = { run: (event: unknown) => void; once: boolean };

/** Listeners by event type; `fire` runs them as a browser would, dropping `once` ones. */
function target() {
  const listeners = new Map<string, Listener[]>();
  return {
    addEventListener(type: string, run: (event: unknown) => void, options?: { once?: boolean }) {
      listeners.set(type, [...(listeners.get(type) ?? []), { run, once: options?.once === true }]);
    },
    fire(type: string, event: unknown = {}) {
      const all = listeners.get(type) ?? [];
      listeners.set(
        type,
        all.filter((listener) => !listener.once),
      );
      for (const listener of all) listener.run(event);
    },
  };
}

const WAIT = "/authorize/wait?session=s";
const SCHEME = "studiumautopilot://approve/t";

/** Runs the script on a page with a wait element and/or the consent link, on a phone unless `computer`. */
function page(options: { wait?: boolean; open?: boolean; computer?: boolean }) {
  const went: string[] = [];
  const timers: (() => void)[] = [];
  const doc = { ...target(), visibilityState: "hidden" };
  const win = target();
  const waitElement = options.wait ? { dataset: { wait: WAIT, refresh: "3" } } : null;
  const openElement = options.open ? { ...target(), href: WAIT, dataset: { open: SCHEME } } : null;
  const location = {
    replace: (url: string) => went.push(`replace ${url}`),
    assign: (url: string) => went.push(`assign ${url}`),
    set href(url: string) {
      went.push(`href ${url}`);
    },
  };
  const document = {
    ...doc,
    querySelector: (selector: string) =>
      selector === "[data-wait]" ? waitElement : selector === "a[data-open]" ? openElement : null,
  };
  const run = new Function("document", "location", "matchMedia", "setTimeout", "addEventListener", PAGE_SCRIPT);
  run(
    document,
    location,
    () => ({ matches: options.computer === true }),
    (callback: () => void) => timers.push(callback),
    win.addEventListener,
  );
  const tap = () => {
    let prevented = false;
    openElement?.fire("click", { preventDefault: () => (prevented = true) });
    return prevented;
  };
  const show = (state: "visible" | "hidden") => {
    document.visibilityState = state;
    document.fire("visibilitychange");
  };
  return { went, timers, tap, show };
}

describe("sign-in page script", () => {
  it("is allowed by its own hash and nothing else", () => {
    expect(PAGE_SCRIPT_HASH).toBe(`sha256-${createHash("sha256").update(PAGE_SCRIPT, "utf8").digest("base64")}`);
  });

  it("is plain text a page can carry inline", () => {
    expect(PAGE_SCRIPT).not.toMatch(/<\/?script|<!--/i);
  });

  it("asks the wait page again as soon as the student comes back to the browser, once", () => {
    const wait = page({ wait: true });
    wait.show("hidden");
    expect(wait.went).toEqual([]);
    wait.show("visible");
    expect(wait.went).toEqual([`replace ${WAIT}`]);
    wait.timers.forEach((timer) => timer());
    expect(wait.went).toEqual([`replace ${WAIT}`]);
  });

  it("asks the wait page again by timer while the student stays", () => {
    const wait = page({ wait: true });
    wait.timers.forEach((timer) => timer());
    expect(wait.went).toEqual([`replace ${WAIT}`]);
  });

  it("opens the app with the first tap on a phone and goes on to the wait page as the browser steps back", () => {
    const consent = page({ open: true });
    expect(consent.tap()).toBe(true);
    expect(consent.went).toEqual([`href ${SCHEME}`]);
    consent.show("hidden");
    expect(consent.went).toEqual([`href ${SCHEME}`, `assign ${WAIT}`]);
  });

  it("goes to the wait page on a second tap when the app didn't open, and only once", () => {
    const consent = page({ open: true });
    consent.tap();
    consent.tap();
    expect(consent.went).toEqual([`href ${SCHEME}`, `assign ${WAIT}`]);
    consent.show("hidden");
    consent.tap();
    expect(consent.went).toEqual([`href ${SCHEME}`, `assign ${WAIT}`]);
  });

  it("leaves the link to the wait page and its QR code alone on a computer", () => {
    const consent = page({ open: true, computer: true });
    expect(consent.tap()).toBe(false);
    expect(consent.went).toEqual([]);
  });
});
