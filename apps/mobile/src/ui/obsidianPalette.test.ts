import { describe, expect, it } from "vitest";
import { chroma, contrast, hue, mix, okLabDistance } from "./colour";
import { OBSIDIAN_AMBER, OBSIDIAN_STRIP, OBSIDIAN_TINT } from "./obsidianPalette";
import {
  CATEGORY_COLOURS, EVENT_KIND_COLOURS, LOOKS, MARK_COLOURS, MODULE_COLOURS, PALETTES, colourSetOf, edgeColour, ink, leadColour, lookOf, mark, perLook, roomColour,
  schemeOf, selectionRing, themeFor, tint, type Look, type MarkKey, type Palette, type Scheme,
} from "./theme";

const OBSIDIAN: readonly Look[] = ["obsidianLight", "obsidianDark"];
const COLOUR = /^(#[0-9a-f]{6}|rgba\(\d+, \d+, \d+, [\d.]+\))$/;

/**
 * The template's design "Elfenbein" as its stylesheet has it (`eba-paper-elfenbein.css`; the module colours in `eba-core.css`).
 * The palette may differ only where docs/design.md says so: `faint` and light's `warn` as words.
 */
const TEMPLATE = {
  light: {
    bg: "#faf6ee", card: "#fffdf8", surface2: "#f3eee2", border: "#e6dccb", borderStrong: "#cbbfa8", text: "#2a2119", muted: "#65594a", faint: "#776e61",
    accent: "#2c3440", accentText: "#2c3440", accentSoft: "rgba(44, 52, 64, 0.07)", good: "#1f7a4d", warn: "#a8660b", bad: "#b42318", info: "#3b5f86",
    uni: "#2d5f9e", event: "#6c0069", modules: ["#2763ba", "#147874", "#7b63c7", "#1292c0", "#508524", "#b54879"], track: "#efe9dc", trackBorder: "#ddd3c1",
  },
  dark: {
    bg: "#1b1813", card: "#221e18", surface2: "#29251e", border: "#373027", borderStrong: "#4f4637", text: "#ece4d4", muted: "#b3a892", faint: "#918672",
    accent: "#4b5566", accentText: "#b9c3d3", accentSoft: "rgba(185, 195, 211, 0.12)", good: "#62bf8c", warn: "#dea64a", bad: "#ec7468", info: "#8aa9d0",
    uni: "#7fa6e6", event: "#fb80fc", modules: ["#678dee", "#349794", "#b09ef9", "#3ac1f0", "#82bf57", "#e380a9"], track: "#16130f", trackBorder: "#332e26",
  },
} as const;

const alpha = (rgba: string) => Number(/([\d.]+)\)$/.exec(rgba)?.[1]);

describe("looks", () => {
  it("name a colour set in a scheme, and the app's own set keeps the scheme's name", () => {
    expect(LOOKS).toEqual(["light", "dark", "obsidianLight", "obsidianDark"]);
    expect(LOOKS.map((look) => [schemeOf(look), colourSetOf(look)])).toEqual([["light", "app"], ["dark", "app"], ["light", "obsidian"], ["dark", "obsidian"]]);
    for (const look of LOOKS) expect(lookOf(schemeOf(look), colourSetOf(look))).toBe(look);
    expect(perLook((look) => look.length)).toEqual({ light: 5, dark: 4, obsidianLight: 13, obsidianDark: 12 });
  });

  it("define every token in both sets and both schemes", () => {
    const tokens = Object.keys(PALETTES.light).sort();
    const marks = Object.keys(MARK_COLOURS.light).sort();
    for (const look of LOOKS) {
      expect(Object.keys(PALETTES[look]).sort(), look).toEqual(tokens);
      for (const [token, value] of Object.entries(PALETTES[look])) expect(value, `${look} ${token}`).toMatch(COLOUR);
      expect(Object.keys(CATEGORY_COLOURS[look]).sort(), look).toEqual(["deadline", "documents", "exam", "learning", "neutral", "teaching"]);
      expect(Object.keys(EVENT_KIND_COLOURS[look]).sort(), look).toEqual(["event", "exam", "uni"]);
      expect(MODULE_COLOURS[look], look).toHaveLength(6);
      expect(Object.keys(MARK_COLOURS[look]).sort(), look).toEqual(marks);
      const all = [...Object.values(CATEGORY_COLOURS[look]), ...Object.values(EVENT_KIND_COLOURS[look]), ...MODULE_COLOURS[look], ...Object.values(MARK_COLOURS[look])];
      for (const value of all) expect(value, look).toMatch(/^#[0-9a-f]{6}$/);
      expect(themeFor(look)).toMatchObject({ look, scheme: schemeOf(look), colourSet: colourSetOf(look), colors: PALETTES[look] });
    }
  });
});

describe.each(OBSIDIAN)("the Obsidian set (%s)", (look) => {
  const scheme: Scheme = schemeOf(look);
  const p = PALETTES[look];
  const template = TEMPLATE[scheme];
  const kinds = EVENT_KIND_COLOURS[look];
  const modules = MODULE_COLOURS[look];
  const selectedRow = (surface: string) => mix(p.accentText, surface, alpha(p.accentSoft));

  it("has the template's colours, value for value", () => {
    const direct = ["bg", "card", "surface2", "border", "borderStrong", "text", "muted", "accent", "accentText", "accentSoft", "good", "bad", "info", "track", "trackBorder"] as const;
    for (const token of direct) expect(p[token], token).toBe(template[token]);
    // The template frames its cards in both modes; its bars, switches and main buttons are the accent (dark's switch adjusted).
    expect([p.frame, p.progress, p.warnBar]).toEqual([template.border, template.accent, template.warn]);
    if (scheme === "light") expect(p.switchOn).toBe(template.accent);
    expect(OBSIDIAN_AMBER[scheme]).toBe(template.warn);
    expect(kinds).toEqual({ exam: template.bad, uni: template.uni, event: template.event });
    expect(modules).toEqual(template.modules);
  });

  it("moves only the text colours that missed 4.5:1, and only as far as it takes", () => {
    const moved = (Object.keys(template) as (keyof typeof template)[]).filter((token) => token in p && p[token as keyof Palette] !== template[token]);
    expect(moved).toEqual(scheme === "light" ? ["faint", "warn"] : ["faint"]);
    // The template's values miss it: faint on the second surface, light's amber on the page.
    expect(contrast(template.faint, p.surface2)).toBeLessThan(4.5);
    expect(okLabDistance(p.faint, template.faint)).toBeLessThanOrEqual(0.02);
    if (scheme === "light") expect(contrast(template.warn, p.bg)).toBeLessThan(4.5);
    expect(okLabDistance(p.warn, template.warn)).toBeLessThanOrEqual(0.02);
  });

  // Review 17.11.: dark's accent as a switch's track stood 2.2:1 on the card.
  it("lifts dark's switch the least that stands 3:1 on every surface, in the accent's slate", () => {
    if (scheme === "light") return;
    for (const surface of [p.card, p.bg, p.surface2]) expect(contrast(p.switchOn, surface), surface).toBeGreaterThanOrEqual(3);
    expect(contrast(p.switchOn, p.surface2)).toBeLessThan(3.02);
    expect(Math.abs(hue(p.switchOn) - hue(template.accent))).toBeLessThanOrEqual(2);
    expect(Math.abs(chroma(p.switchOn) - chroma(template.accent))).toBeLessThanOrEqual(0.002);
    expect(contrast("#ffffff", p.switchOn)).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps text, muted, faint and links readable on page, card and the second surface, and the states as words on page and card", () => {
    for (const surface of [p.bg, p.card, p.surface2]) {
      for (const colour of [p.text, p.muted, p.faint, p.accentText]) expect(contrast(colour, surface), `${colour} on ${surface}`).toBeGreaterThanOrEqual(4.5);
    }
    for (const surface of [p.bg, p.card]) {
      for (const colour of [p.good, p.warn, p.bad, p.info, ...Object.values(CATEGORY_COLOURS[look])]) expect(contrast(colour, surface), `${colour} on ${surface}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("carries its label on the accent's fill, a chosen segment and a selected row", () => {
    expect(contrast(p.onAccent, p.accent)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(p.onSelection, p.selection)).toBeGreaterThanOrEqual(4.5);
    for (const surface of [p.bg, p.card]) {
      for (const colour of [p.text, p.muted, p.accentText]) expect(contrast(colour, selectedRow(surface)), `${colour} on ${surface}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("derives a chosen segment's fill from the accent's text tone on the card, apart from its track and the card, and rings it", () => {
    expect(p.selection).toBe(mix(p.accentText, p.card, 0.24));
    for (const surface of [p.surface2, p.card]) expect(okLabDistance(p.selection, surface), surface).toBeGreaterThanOrEqual(0.09);
    expect(selectionRing(look)).toBe(p.accentText);
  });

  it("thins a colour over the surface as the template's color-mix does", () => {
    const shares = OBSIDIAN_TINT[scheme];
    expect(shares).toEqual(scheme === "light" ? { lecture: 0.35, outlined: 0.08, exception: 0.12, chip: 0.17, soft: 0.13, row: 0.08 } : { lecture: 0.28, outlined: 0.12, exception: 0.12, chip: 0.17, soft: 0.13, row: 0.05 });
    for (const colour of modules) {
      expect(tint(look, colour, "lecture")).toBe(mix(colour, p.bg, shares.lecture));
      expect(tint(look, colour, "outlined", p.card)).toBe(mix(colour, p.card, shares.outlined));
    }
    expect(tint(look, kinds.uni, "chip", p.card)).toBe(mix(kinds.uni, p.card, 0.17));
    expect(tint(look, p.good, "soft", p.card)).toBe(mix(p.good, p.card, 0.13));
  });

  it("starts every amber that isn't a word from the template's amber: fills, bars and marks", () => {
    const amber = OBSIDIAN_AMBER[scheme];
    expect(tint(look, p.warn, "exception")).toBe(mix(amber, p.bg, 0.12));
    expect(tint(look, p.warn, "soft", p.card)).toBe(mix(amber, p.card, 0.13));
    expect([p.warnBar, MARK_COLOURS[look].warn, MARK_COLOURS[look].deadline]).toEqual([amber, amber, amber]);
  });

  it("draws marks, edges and a week box's first line as the template does: the colour itself, the text colour for the line", () => {
    for (const colour of [...modules, ...Object.values(kinds)]) {
      expect(mark(look, colour, "strong")).toBe(colour);
      expect(mark(look, colour, "middle")).toBe(colour);
      expect(edgeColour(look, colour)).toBe(colour);
      expect(leadColour(look, colour)).toBe(p.text);
    }
    const { neutral, deadline, warn, ...marks } = MARK_COLOURS[look];
    expect(neutral).toBe(p.faint);
    expect([deadline, warn]).toEqual([OBSIDIAN_AMBER[scheme], OBSIDIAN_AMBER[scheme]]);
    expect(marks).toEqual({ ...CATEGORY_COLOURS[look], neutral: undefined, deadline: undefined, good: p.good, bad: p.bad, info: p.info, event: kinds.event } as Partial<Record<MarkKey, string>>);
  });

  it("writes a week box's lines 4.5:1 on a lecture's fill and an outlined box, on the page and on the card", () => {
    const room = roomColour(look, true);
    expect(room).toBe(mix(p.text, p.muted, scheme === "light" ? 0.35 : 0.25));
    expect(roomColour(look, false)).toBe(room);
    for (const colour of modules) {
      for (const base of [p.bg, p.card]) {
        for (const kind of ["lecture", "outlined"] as const) {
          const fill = tint(look, colour, kind, base);
          expect(contrast(room, fill), `${colour} ${kind}`).toBeGreaterThanOrEqual(4.5);
          expect(contrast(leadColour(look, colour), fill), `${colour} ${kind}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
    // A changed session's line in amber on its amber fill.
    for (const base of [p.bg, p.card]) {
      const fill = tint(look, p.warn, "exception", base);
      expect(contrast(ink(look, p.warn, fill), fill)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("writes a colour's word on that colour's soft tint 4.5:1 (a date block, a pill's state, a tile's label)", () => {
    const colours = [...Object.values(CATEGORY_COLOURS[look]), ...Object.values(kinds), ...modules, p.good, p.warn, p.bad, p.info, p.accentText];
    for (const colour of colours) {
      const fill = tint(look, colour, "soft", p.card);
      expect(contrast(ink(look, colour, fill), fill), colour).toBeGreaterThanOrEqual(4.5);
      // A pill's label and a row's title are the text colour.
      expect(contrast(p.text, fill), colour).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p.muted, fill), colour).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps the shares of the template's semester strip", () => {
    expect(OBSIDIAN_STRIP).toEqual({ lecture: 0.48, exam: 0.3, break: 0.3, free: 0.07, past: 0.38 });
  });
});

describe("the app's own set", () => {
  it("is what it was before a second set came: the same bars, tracks and words", () => {
    for (const scheme of ["light", "dark"] as const) {
      const p = PALETTES[scheme];
      expect([p.track, p.trackBorder, p.progress]).toEqual([p.surface2, p.border, p.accentText]);
      // `ink` leaves a colour that reads alone: amber on a changed session's fill, a kind on its own soft tint.
      const exception = tint(scheme, p.warn, "exception");
      expect(ink(scheme, p.warn, exception)).toBe(p.warn);
      for (const colour of [p.warn, EVENT_KIND_COLOURS[scheme].exam, EVENT_KIND_COLOURS[scheme].uni]) expect(ink(scheme, colour, tint(scheme, colour, "soft", p.card))).toBe(colour);
      expect([roomColour(scheme, true), roomColour(scheme, false)]).toEqual([scheme === "light" ? p.text : p.muted, p.muted]);
      // Its chosen segment or chip is its tone alone, as it was.
      expect(selectionRing(scheme)).toBeNull();
    }
  });
});
