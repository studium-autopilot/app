import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SCREEN_PAGE, SCREENS, pickScreens } from "./screens.mjs";
import { parseArgs, stepError } from "./web-args.mjs";
import { PAGE_FLAGS, PAGE_OPTIONS, pageSettings } from "./web-options.mjs";
import { VIEWPORTS, sizeOf } from "./web-page.mjs";

const AREAS = readFileSync(new URL("../.claude/skills/verify-app/areas.md", import.meta.url), "utf8").toLowerCase();

describe("the screen catalog", () => {
  it("names every screen once, in lower case with dashes, never `all`", () => {
    const ids = SCREENS.map((screen) => screen.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z][a-z0-9-]*$/);
    expect(ids).not.toContain("all");
  });

  it("gives each screen an area of the verification map and a line saying what it shows", () => {
    for (const screen of SCREENS) {
      expect([screen.id, AREAS.includes(screen.area)]).toEqual([screen.id, true]);
      expect(screen.what.length).toBeGreaterThan(3);
      for (const viewport of screen.viewports ?? []) expect([screen.id, Object.hasOwn(VIEWPORTS, viewport)]).toEqual([screen.id, true]);
    }
  });

  it("reads every screen's arguments as web-shot does, steps checking where they landed", () => {
    for (const screen of SCREENS) {
      const parsed = parseArgs([...SCREEN_PAGE, ...screen.args], { options: { ...PAGE_OPTIONS }, flags: { ...PAGE_FLAGS } });
      expect([screen.id, parsed.error]).toEqual([screen.id, undefined]);
      expect([screen.id, pageSettings(parsed.options, parsed.flags).error]).toEqual([screen.id, undefined]);
      for (const step of parsed.steps) expect([screen.id, stepError(step, { hasTime: true, sizeOf })]).toEqual([screen.id, null]);
      const acts = parsed.steps.some((step) => !step.kind.startsWith("expect"));
      if (acts) expect([screen.id, parsed.steps.at(-1).kind.startsWith("expect")]).toEqual([screen.id, true]);
      // Viewport and dark belong to the run, so one catalog serves iPhone, iPad and both appearances.
      expect([screen.id, parsed.options.viewport, parsed.flags.dark]).toEqual([screen.id, PAGE_OPTIONS.viewport, false]);
    }
  });
});

describe("pickScreens", () => {
  it("picks by id and by area in catalog order, and all of them for `all`", () => {
    // `termine` is a screen and an area: the screen wins, `area:termine` is the area.
    expect(pickScreens(["termine"]).screens.map((s) => s.id)).toEqual(["termine"]);
    expect(pickScreens(["area:termine"]).screens.map((s) => s.id)).toContain("termin-neu");
    expect(pickScreens(["unterlagen"]).screens.map((s) => s.id)).toContain("unterlagen-ordner");
    expect(pickScreens(["modul", "heute"]).screens.map((s) => s.id)[0]).toBe("heute");
    expect(pickScreens(["all"]).screens).toBe(SCREENS);
    expect(pickScreens([]).screens).toEqual([]);
  });

  it("names a word that is neither", () => {
    expect(pickScreens(["termine", "nirgends"]).error).toMatch(/no screen or area nirgends/);
  });
});
