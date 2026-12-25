import { describe, expect, it, vi } from "vitest";
import { cleanText, press, renderUi, textOf, type RenderOptions } from "../../../../ui/testing/renderUi";

vi.mock("react-native", async () => (await import("../../../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock(
  "react-native-safe-area-context",
  async () => (await import("../../../../ui/testing/rnMocks")).rnMocks.safeArea,
);
vi.mock("expo-symbols", async () => (await import("../../../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));
const bar = vi.hoisted(() => ({ version: "a" as string | null }));
vi.mock("../../../shell/navShell", () => ({ useFiveTabs: () => bar.version }));

import { contrast, ON_FIELD, themeFor } from "../../../../ui/tokens";
import { LOOKS, MODULE_COLOURS } from "../../../../ui/tokens/palette";
import type { Block, Day, News } from "../dayTypes";
import { doorShort } from "../door";
import { plateWidth } from "../parts";
import { dayStates, opened } from "../testing/dayStates";
import { footLines } from "./ChangesFoot";
import { programmeOf } from "./programmeRows";
import { footOn, paleOn, paperOf, pastOf } from "./onField";
import { fieldColour, PlakatDay } from "./PlakatDay";

const STATES = dayStates();
const state = (name: string) => {
  const day = STATES[name];
  if (!day) throw new Error(name);
  return day;
};

function shown(day: Day, options: RenderOptions = {}) {
  const tree = renderUi(
    <PlakatDay
      day={day}
      greeting={null}
      name="Anna"
      semester={["3. FS · WS 2026/27", "3. FS · WS 26/27"]}
      week={null}
      onField={() => undefined}
    />,
    { width: 402, height: 874, ...options },
  );
  // Each text apart: `tree.text()` runs a number into the words after it.
  const text = cleanText(tree.findAllByType("Text").map(textOf).join(" ")).replace(/\s+/g, " ");
  const labels = tree.all().map((node) => String(node.props.accessibilityLabel ?? ""));
  return { tree, text, all: cleanText(`${text} ${labels.join(" ")}`) };
}

const SIZES: [string, RenderOptions][] = [
  ["402 pt", {}],
  ["375 x 667", { width: 375, height: 667 }],
  ["320 pt", { width: 320, height: 568 }],
  ["x1.35", { fontScale: 1.35 }],
  ["320 pt, x1.35", { width: 320, height: 568, fontScale: 1.35 }],
  ["x3.1", { fontScale: 3.1 }],
  ["dark", { scheme: "dark" }],
];

const told = ({ news, lead, date, moment }: Day) =>
  moment !== "far" &&
  news.some((item) => !item.more && item.date === date && item.name === lead?.name && item.word === lead.state);

describe.each(SIZES)("Plakat at %s", (_, options) => {
  it.each(Object.entries(STATES))("%s: every fact is on the page", (_name, day) => {
    const { text, all } = shown(day, options);
    expect(all).not.toMatch(/undefined|NaN|null|\[object/);
    expect(text).toMatch(/3\. FS · WS (20)?26\/27/);
    const visible: (string | null | undefined)[] = [
      day.big.value,
      day.lead?.name,
      day.lead?.door?.number,
      day.deadline?.title,
      day.deadline?.at,
      day.deadline?.distance,
      day.deadline ? null : day.noDeadline.value,
      day.deadline ? null : day.noDeadline.sub,
      day.exam?.title,
      day.exam?.guess,
      day.deadline?.guess,
      day.test?.title,
      day.test?.at,
      day.noExam?.value,
      day.cards.count ? String(day.cards.count) : null,
      day.documents ? `${day.documents.count} neu in ILIAS` : null,
      day.changes?.ilias ? `ILIAS ${day.changes.ilias} Änderungen` : null,
      day.age?.text,
      day.login ? null : day.empty?.title,
      day.login?.text,
      day.login?.button,
      day.login?.later ? "Später" : null,
      ...day.registrations.flatMap((item) => [String(item.days ?? item.count), item.what]),
      day.lead && day.moment === "far" ? day.pause : null,
    ];
    for (const fact of visible) if (fact) expect(text.toLowerCase()).toContain(fact.toLowerCase());
    if (day.learn && day.learn.open) expect(text).toContain("2:35");
    if (day.learn?.spent) expect(text).toContain("25 Min. abgehakt");
    if (day.changes) {
      const named = day.news.filter((item) => text.includes(`${item.name} ${item.word}`));
      // The poster itself says what changed about its class.
      const rest = day.news.length - named.length - (told(day) ? 1 : 0);
      if (rest) expect(text).toContain(`+ ${rest} weitere`);
      // A class of the drawn day may say it in its own line, beside its hour.
      const ownLine = (item: News) =>
        item.date === day.date && day.blocks.some((block) => block.name === item.name && block.state === item.word);
      for (const item of named) if (!ownLine(item)) expect(text).toContain(item.when);
    }
  });

  it.each(Object.entries(STATES))("%s: the rooms of the day's later classes can be read", (_name, day) => {
    const { text } = shown(day, options);
    const ahead = day.blocks.filter((block) => day.date !== day.today || block.end > day.minute);
    if (day.moment === "far") {
      // Classes of a day weeks away would read as today's.
      for (const { door, key } of day.later)
        if (door && key !== day.lead?.key && door.number !== day.lead?.door?.number)
          expect(text).not.toContain(doorShort(door));
      return;
    }
    for (const block of ahead) {
      if (block.key === day.lead?.key || !block.door) continue;
      expect(text).toMatch(new RegExp(`${doorShort(block.door)}|\\b${block.door.number}\\b`));
    }
    if (ahead.some((block) => block.off)) expect(text).toContain("fällt aus");
    if (ahead.some((block) => block.unsure)) expect(text).toContain("je nach Gruppe");
  });

  it.each(Object.entries(STATES))("%s: what can be tapped says what it is and does something", (_name, day) => {
    const { tree } = shown(day, options);
    for (const node of tree.findAllByType("Pressable")) {
      expect(node.props.accessibilityRole).toBe("button");
      expect(node.props.accessibilityLabel).toBeTruthy();
      const before = opened.length;
      if (["Suchen", "Campus und Einstellungen"].includes(String(node.props.accessibilityLabel))) continue;
      press(node);
      expect(opened.length).toBe(before + 1);
    }
  });
});

describe("Plakat", () => {
  it("reads from the head over the day and the changes to what is due", () => {
    const day = state("a class runs, everything is new");
    const { text } = shown(day);
    const order = ["Guten Tag", "noch", day.lead?.name, "fällt aus", "2 Änderungen", day.deadline?.title, "Karten"];
    const at = order.map((words) => text.indexOf(words ?? "?"));
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(at[0]).toBeGreaterThanOrEqual(0);
  });

  it("puts the registration right under the field, before the dates", () => {
    const { text } = shown(state("the registration closes soon"));
    expect(text.indexOf("zum Anmelden")).toBeGreaterThan(0);
    expect(text.indexOf("zum Anmelden")).toBeLessThan(text.indexOf("Karten"));
  });

  it("names the changes that fit and counts the rest, but never counts a single one", () => {
    const day = state("a class runs, everything is new");
    const news = (count: number) =>
      Array.from({ length: count }, (_, i) => ({ ...(day.news[0] as News), key: `n${i}`, name: `Kurs ${i}` }));
    const lines = (count: number, options: RenderOptions = {}) =>
      shown({ ...day, blocks: [], news: news(count) }, options).text;
    expect(lines(5)).not.toContain("weitere");
    expect(lines(7)).toContain("+ 3 weitere Änderungen im Stundenplan");
    expect(lines(7)).toContain("ILIAS 2 Änderungen");
    expect(lines(4, { width: 375, height: 667 })).toContain("+ 2 weitere");
  });

  it("says the old room of the class a break ends with", () => {
    expect(shown(state("between two semesters")).text).toContain("Raum geändert, statt Neue Aula, HS 10");
  });

  it("has version C's round button beside the search, and only there", () => {
    const names = () =>
      shown(state("the evening before"))
        .tree.findAllByRole("button")
        .map((node) => node.props.accessibilityLabel);
    expect(names()).not.toContain("Campus und Einstellungen");
    bar.version = "c";
    expect(names()).toEqual(expect.arrayContaining(["Suchen", "Campus und Einstellungen"]));
    bar.version = "a";
  });

  it("lists at its foot what the poster doesn't say itself, and what falls out later today though it was seen", () => {
    const day = state("a class runs, everything is new");
    expect(footLines({ day, rows: [] }).map(({ when, name, word }) => [when, name, word])).toEqual([
      ["14:15", "Mathe", "fällt aus"],
      ["heute", "Jahresabschluss", "fällt aus"],
      ["morgen", "Mathe", "Raum geändert"],
      ["Do 07.01.", "Mikro II", "fällt aus"],
    ]);
    const moved = { ...(day.news[1] as News), date: day.date, more: null };
    expect(footLines({ day: { ...day, news: [moved] }, rows: [] }).map(({ word }) => word)).toEqual(["fällt aus"]);
    const rows = programmeOf(day, null);
    expect(rows.filter(({ block }) => block.off)).toHaveLength(1);
    expect(footLines({ day, rows })).toHaveLength(3);
  });

  it("says a change once where the programme has a line for that class, and both of two classes with one name", () => {
    const day = state("a class runs, everything is new");
    const rows = programmeOf(day, null);
    const told = rows.find(({ block }) => block.off);
    const news: News = {
      ...(day.news[1] as News),
      date: day.date,
      more: null,
      name: "Mathe",
      word: "fällt aus",
      off: true,
    };
    const words = (list: News[]) => footLines({ day: { ...day, news: list, changes: day.changes }, rows });
    expect(told?.block.name).toBe("Mathe");
    expect(words([news, day.news[2] as News]).map(({ name }) => name)).toEqual(["Mikro II"]);
    expect(words([news, { ...news, key: "other" }])).toHaveLength(1);
  });

  it("lists every change in a break, the one of the class it ends with too", () => {
    const day = state("the Christmas break");
    const lead = day.lead as Block;
    const news: News = { ...(day.news[0] as News), date: day.date, more: null, name: lead.name, word: "Raum geändert" };
    const changed = { ...day, lead: { ...lead, state: "Raum geändert" }, news: [news, ...day.news] };
    expect(footLines({ day: changed, rows: [] })).toEqual(changed.news);
  });

  it("keeps the way to Änderungen where the only new change is the poster's own class's", () => {
    const day = state("a class runs, everything is new");
    const own = { ...(day.news[1] as News), date: day.date, more: null };
    const only: Day = {
      ...day,
      blocks: day.lead ? [day.lead] : [],
      news: [own],
      changes: day.changes && { ...day.changes, ilias: 0 },
    };
    expect(footLines({ day: only, rows: [] }).map(({ word }) => word)).toEqual(["Raum geändert"]);
    expect(footLines({ day: { ...only, changes: day.changes }, rows: [] })).toEqual([]);
  });

  it("leaves a class its name beside a room of many words", () => {
    const { lead } = state("the next room lies outside the lecture halls");
    if (!lead?.door) throw new Error("no door");
    expect(plateWidth(lead.door, 36, 1)).toBeLessThanOrEqual(132);
    expect(plateWidth({ building: null, label: null, number: "Hörsaal der alten Universitätsbibliothek" }, 36, 1)).toBe(
      132,
    );
  });

  it("has room on the plate for the number it strikes out", () => {
    const door = { building: "Kupferbau", label: "Hörsaal", number: "0.02" };
    const plain = plateWidth(door, 36, 1);
    expect(plateWidth(door, 36, 1, { ...door, number: "10" })).toBeGreaterThan(plain);
    expect(plateWidth(door, 36, 1, door)).toBe(plain);
  });

  it.each([1, 1.35, 1.65, 3.1])("keeps the new number large after a move from a room of words (x%s)", (fontScale) => {
    const day = state("a class runs, everything is new");
    const lead = day.lead as Block;
    const size = (before: string) => {
      const door = { building: "Neue Aula", label: "Hörsaal", number: "9" };
      const moved = { ...lead, door, before: { building: "Neue Aula", label: null, number: before } };
      const { tree, text } = shown({ ...day, lead: moved }, { fontScale });
      const number = tree.findAllByType("Text").find((node) => cleanText(textOf(node)) === "9");
      return { size: Number(number?.style.fontSize), words: text.includes(`statt ${before}`) };
    };
    expect(size("Großer Senat")).toEqual({ size: 36, words: true });
    for (const room of ["Audimax", "10"]) expect(size(room).size).toBeGreaterThanOrEqual(0.7 * 36);
  });

  it("names the building of a later class in its line", () => {
    const day = state("a class runs, everything is new");
    const later = day.later.map((block) => ({
      ...block,
      door: { building: "Altes Lager", label: "Raum", number: "3" },
    }));
    const blocks = day.blocks.map((block) => later.find((one) => one.key === block.key) ?? block);
    expect(shown({ ...day, later, blocks }, { fontScale: 3.1 }).text).toContain("Raum 3 Altes Lager");
  });

  it("strikes a cancelled class's name and says it in a word too", () => {
    const { tree } = shown(state("the first class is an hour away, one fell out"));
    const struck = tree.findAllByType("Text").filter((node) => node.style.textDecorationLine === "line-through");
    expect(struck.map((node) => cleanText(textOf(node)))).toContain("Jahresabschluss");
  });

  it.each(LOOKS)("keeps every ink readable on every field (%s)", (look) => {
    const theme = themeFor(look);
    const lead = state("a class runs, everything is new");
    const running = (colour: string) => fieldColour({ ...lead, lead: { ...(lead.lead as Block), colour } }, theme);
    const fields = [
      ...MODULE_COLOURS[look].map(running),
      fieldColour(state("the Christmas break"), theme),
      fieldColour(state("an exam today"), theme),
      fieldColour(state("the evening before"), theme),
    ];
    for (const field of fields) {
      const foot = footOn(field);
      for (const [ink, ground] of [
        [ON_FIELD.ink, field],
        [paleOn(field), field],
        [ON_FIELD.amber, field],
        [ON_FIELD.ink, foot],
        [paleOn(foot), foot],
        [ON_FIELD.amber, foot],
      ] as const)
        expect(contrast(ink, ground), `${ink} on ${ground}`).toBeGreaterThanOrEqual(4.5);
      for (const colour of MODULE_COLOURS[look]) {
        expect(contrast(ON_FIELD.print, paperOf(colour))).toBeGreaterThanOrEqual(4.5);
        expect(contrast(ON_FIELD.ink, pastOf(colour, field))).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("is red on an exam day, slate for another day, blue in a break", () => {
    const theme = themeFor("obsidianLight");
    const colour = (name: string) => fieldColour(state(name), theme);
    expect(colour("the evening before")).toBe(theme.colors.stage);
    expect(colour("a new student without a login")).toBe(theme.colors.stage);
    const all = ["the evening before", "an exam today", "the Christmas break", "a class runs, everything is new"].map(
      colour,
    );
    expect(new Set(all).size).toBe(4);
  });
});
