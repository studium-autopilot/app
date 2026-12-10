import { describe, expect, it } from "vitest";
import { centreOf, coveredBy, press, topmostIfItTookTouches } from "./web-tap.mjs";

/** Playwright's error for a click whose target stayed covered, as it reads (call log lines, colour codes included). */
const COVERED_ERROR = new Error(
  [
    "locator.click: Timeout 10000ms exceeded.",
    "Call log:",
    "  - waiting for getByText('+3').first()",
    '\u001b[2m    - <button role="button" aria-label="Do 29., 4 Termine" class="css-1">…</button> from <div class="css-2">…</div> subtree intercepts pointer events\u001b[22m',
    "  - retrying click action",
  ].join("\n"),
);
const HIDDEN_ERROR = new Error("locator.click: Timeout 10000ms exceeded.\nCall log:\n  - element is not visible");

/** A page and a located element that record what was pressed; `click` throws `error` when given. */
/**
 * `passThrough`: the element lets touches through (`pointer-events: none`), as the month's "+n" does. `topmost`: were it to take
 * touches, it would be the topmost thing at its middle (what Playwright saw lies under it, not over it).
 */
function fakes({ error = null, box = { x: 100, y: 200, width: 40, height: 20 }, chooser = null, passThrough = true, topmost = true, landsAfter = 0 } = {}) {
  const pressed = [];
  const chosen = [];
  const listeners = new Set();
  const page = {
    mouse: { click: async (x, y, options) => pressed.push({ by: "mouse", x, y, options }) },
    on: (event, listener) => event === "filechooser" && listeners.add(listener),
    off: (event, listener) => listeners.delete(listener),
  };
  const target = {
    click: async (options) => {
      if (error) throw error;
      // The press takes `landsAfter` ms to land; a chooser opens `chooser` ms after it did.
      await new Promise((done) => setTimeout(done, landsAfter));
      pressed.push({ by: "click", options });
      if (chooser !== null) setTimeout(() => listeners.forEach((listener) => listener({ setFiles: async (files) => chosen.push(...files) })), chooser);
    },
    scrollIntoViewIfNeeded: async () => undefined,
    boundingBox: async () => box,
    evaluate: async (fn) => (fn === topmostIfItTookTouches ? topmost : passThrough),
  };
  return { page, target, pressed, chosen, listeners };
}

describe("what lies over a target", () => {
  it("names the covering element by its tag and label", () => {
    expect(coveredBy(COVERED_ERROR)).toBe('button "Do 29., 4 Termine"');
    expect(coveredBy(new Error("  - <div class=\"x\"></div> intercepts pointer events"))).toBe("div");
  });

  it("is nothing when the click failed for another reason", () => {
    expect(coveredBy(HIDDEN_ERROR)).toBeNull();
    expect(coveredBy(new Error("element is not enabled"))).toBeNull();
  });
});

describe("the middle of a box", () => {
  it("is the middle, or nothing for a box without area", () => {
    expect(centreOf({ x: 100, y: 200, width: 40, height: 20 })).toEqual({ x: 120, y: 210 });
    expect(centreOf(null)).toBeNull();
    expect(centreOf({ x: 1, y: 1, width: 0, height: 20 })).toBeNull();
  });
});

describe("a press", () => {
  const info = () => undefined;

  it("clicks the element when nothing lies over it", async () => {
    const { page, target, pressed } = fakes();
    await press(page, target, { timeout: 10, info });
    expect(pressed).toEqual([{ by: "click", options: { timeout: 10 } }]);
  });

  it("presses the middle of the element's own box when something stays over it, and says so", async () => {
    const lines = [];
    const { page, target, pressed } = fakes({ error: COVERED_ERROR });
    await press(page, target, { hold: 800, timeout: 10, info: (line) => lines.push(line) });
    expect(pressed).toEqual([{ by: "mouse", x: 120, y: 210, options: { delay: 800 } }]);
    expect(lines).toEqual(['button "Do 29., 4 Termine" lies over it: pressed the middle of its own box, as a finger would']);
  });

  it("presses nothing when a real element lies over one that takes touches itself (a dialog over a button)", async () => {
    const lines = [];
    const { page, target, pressed } = fakes({ error: COVERED_ERROR, passThrough: false });
    await expect(press(page, target, { timeout: 10, info: (line) => lines.push(line) })).rejects.toBe(COVERED_ERROR);
    expect(pressed).toEqual([]);
    expect(lines).toEqual([]);
  });

  it("presses nothing when a real element lies over one that lets touches through (a label under a dialog or a bar)", async () => {
    const lines = [];
    const { page, target, pressed } = fakes({ error: COVERED_ERROR, topmost: false });
    await expect(press(page, target, { timeout: 10, info: (line) => lines.push(line) })).rejects.toBe(COVERED_ERROR);
    expect(pressed).toEqual([]);
    expect(lines).toEqual([]);
  });

  it("presses nothing else when the element can't be pressed for another reason", async () => {
    const { page, target, pressed } = fakes({ error: HIDDEN_ERROR });
    await expect(press(page, target, { timeout: 10, info })).rejects.toBe(HIDDEN_ERROR);
    expect(pressed).toEqual([]);
  });

  it("presses nothing when the covered element has no box", async () => {
    const { page, target, pressed } = fakes({ error: COVERED_ERROR, box: null });
    await expect(press(page, target, { timeout: 10, info })).rejects.toBe(COVERED_ERROR);
    expect(pressed).toEqual([]);
  });

  it("chooses the files in the chooser the press opens, and fails when none opens", async () => {
    const opened = fakes({ chooser: 0 });
    await press(opened.page, opened.target, { files: ["/a.txt", "/b.txt"], timeout: 10, info });
    expect(opened.chosen).toEqual(["/a.txt", "/b.txt"]);
    expect(opened.listeners.size).toBe(0);
    const none = fakes();
    await expect(press(none.page, none.target, { files: ["/a.txt"], timeout: 10, info })).rejects.toThrow("no file chooser opened within 0.02 s of the press");
    expect(none.listeners.size).toBe(0);
  });

  it("gives the chooser its 2 × timeout from when the press landed, however long the press took", async () => {
    // A press landing after 40 ms (a covered click's fallback waits its timeout first), its chooser 15 ms later: within 20 ms
    // of the press, though 55 ms after the step began.
    const slow = fakes({ chooser: 15, landsAfter: 40 });
    await press(slow.page, slow.target, { files: ["/a.txt"], timeout: 10, info });
    expect(slow.chosen).toEqual(["/a.txt"]);
    const late = fakes({ chooser: 60 });
    await expect(press(late.page, late.target, { files: ["/a.txt"], timeout: 10, info })).rejects.toThrow("no file chooser opened within 0.02 s");
  });

  it("stops listening for a chooser when the press fails", async () => {
    const { page, target, listeners } = fakes({ error: HIDDEN_ERROR });
    await expect(press(page, target, { files: ["/a.txt"], timeout: 10, info })).rejects.toBe(HIDDEN_ERROR);
    expect(listeners.size).toBe(0);
  });
});

/** An element in a page whose `elementFromPoint` answers `hitOf(pointerEvents)`; `inline` its own inline pointer-events. */
function element({ inline = null, hitOf }) {
  const props = new Map(inline ? [["pointer-events", inline]] : []);
  const seen = [];
  const self = {
    style: {
      getPropertyValue: (name) => props.get(name)?.[0] ?? "",
      getPropertyPriority: (name) => props.get(name)?.[1] ?? "",
      setProperty: (name, value, priority = "") => props.set(name, [value, priority]),
      removeProperty: (name) => props.delete(name),
    },
    contains: (other) => other === self || other === child,
    ownerDocument: {
      elementFromPoint: (x, y) => {
        seen.push({ x, y, pointerEvents: props.get("pointer-events") });
        return hitOf(self, props.get("pointer-events")?.[0]);
      },
    },
  };
  const child = {};
  return { self, child, props, seen };
}

describe("whether an element would be topmost at a point if it took touches", () => {
  it("is so when the hit lands on it or inside it, tested with touches on (important, over react-native-web's own)", () => {
    const own = element({ hitOf: (self, value) => (value === "auto" ? self : null) });
    expect(topmostIfItTookTouches(own.self, { x: 3, y: 4 })).toBe(true);
    expect(own.seen).toEqual([{ x: 3, y: 4, pointerEvents: ["auto", "important"] }]);
    const inner = element({ hitOf: () => inner.child });
    expect(topmostIfItTookTouches(inner.self, { x: 3, y: 4 })).toBe(true);
  });

  it("is not so when something else is hit there, or nothing", () => {
    expect(topmostIfItTookTouches(element({ hitOf: () => ({}) }).self, { x: 3, y: 4 })).toBe(false);
    expect(topmostIfItTookTouches(element({ hitOf: () => null }).self, { x: 3, y: 4 })).toBe(false);
  });

  it("puts the element's own inline pointer-events back as it was", () => {
    const set = element({ inline: ["none", "important"], hitOf: (self) => self });
    topmostIfItTookTouches(set.self, { x: 0, y: 0 });
    expect(set.props.get("pointer-events")).toEqual(["none", "important"]);
    const unset = element({ hitOf: () => { throw new Error("gone"); } });
    expect(() => topmostIfItTookTouches(unset.self, { x: 0, y: 0 })).toThrow("gone");
    expect(unset.props.has("pointer-events")).toBe(false);
  });
});
