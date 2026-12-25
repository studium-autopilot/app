import { describe, expect, it, vi } from "vitest";
import { cleanText, press, renderUi, textOf, type RenderOptions, type UiNode } from "../../../../ui/testing/renderUi";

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

import type { Day } from "../dayTypes";
import { dayStates, opened } from "../testing/dayStates";
import { ZifferblattDay } from "./ZifferblattDay";

const states = dayStates();
const state = (name: string) => {
  const day = states[name];
  if (!day) throw new Error(`no state "${name}"`);
  return day;
};
const PHONE = { width: 402, height: 874 };
const show = (day: Day, options: RenderOptions = PHONE) =>
  renderUi(
    <ZifferblattDay day={day} greeting={null} name={undefined} semester={[]} week={null} onField={() => undefined} />,
    options,
  );
const labels = (nodes: readonly UiNode[]) =>
  nodes.map((node) => cleanText(String(node.props["accessibilityLabel"] ?? "")));
/** All that can be read or heard, without the dots the app's lists part their facts with. */
const facts = (day: Day, options?: RenderOptions) => {
  const tree = show(day, options);
  return plain(`${tree.text()} ${labels(tree.all()).join(" ")}`);
};
const plain = (text: string) => cleanText(text).replace(/\s·\s/g, ", ").replace(/\s+/g, " ");

describe.each(Object.entries(states))("%s", (_, day) => {
  it.each([
    ["a phone", PHONE],
    ["a small phone", { width: 320, height: 568 }],
    ["large text", { ...PHONE, fontScale: 1.35 }],
    ["the largest text", { ...PHONE, fontScale: 3.1 }],
  ])("says every fact of the moment on %s", (_name, options) => {
    const all = facts(day, options);
    const has = (text: string | null | undefined) => {
      if (text) expect(all).toContain(plain(text));
    };
    has(day.big.value);
    has(day.lead?.name);
    has(day.lead?.door?.number);
    has(day.lead?.state);
    has(day.lead?.spoken);
    if (day.moment !== "far")
      for (const block of [...day.beside, ...day.later]) {
        has(block.name);
        has(block.spoken);
        has(block.door?.number);
        if (block.unsure) expect(all).toContain("je nach Gruppe");
      }
    for (const { name, word, more } of day.news) [name, word, more].forEach(has);
    if (day.changes?.ilias) has(`${day.changes.ilias} Änderungen in ILIAS`);
    has(day.deadline ? day.deadline.title : day.noDeadline.value);
    has(day.deadline?.when);
    has(day.exam ? day.exam.when : day.noExam?.value);
    if (day.test) [day.test.title, day.test.when].forEach(has);
    for (const { what, left } of day.registrations) [what, left].forEach(has);
    if (day.documents) has(String(day.documents.count));
    if (day.cards.count) has("Karten fällig");
    if (day.learn?.open) has(`Lernen heute: ${day.learn.value}`);
    has(day.empty?.title);
    has(day.empty?.meta);
    has(day.login?.text);
    has(day.login?.button);
    has(day.age?.text);
    expect(all).not.toMatch(/undefined|NaN|null/);
  });

  it("draws the ring with few views and gives every tap a role and a label", () => {
    const tree = show(day);
    const turned = tree.all().filter((node) => node.style["transform"]);
    expect(turned.length).toBeLessThan(260);
    for (const button of tree.findAllByType("Pressable")) {
      expect(button.props["accessibilityRole"]).toBe("button");
      expect(button.props["accessibilityLabel"]).toBeTruthy();
    }
  });
});

it("puts exams still to register before every entry under the face", () => {
  const day = state("the registration closes soon");
  const [due] = day.registrations;
  const said = labels(show(day).findAllByType("Pressable"));
  expect(said[1]).toBe(`${due?.what}, ${due?.left}`);
});

const first = (day: Day) => {
  const [face] = show(day)
    .all()
    .filter((node) => node.props["accessibilityLabel"]);
  if (!face) throw new Error("no face");
  return face;
};

describe("the face", () => {
  it("holds the number, the class and its room, and opens the class", () => {
    const face = first(state("a class runs, everything is new"));
    const inside = cleanText(textOf(face));
    for (const words of ["noch", "60", "Min.", "Mathe", "Hörsaal 25", "Kupferbau"]) expect(inside).toContain(words);
    opened.length = 0;
    press(face);
    expect(opened).toEqual(["math"]);
  });

  it("keeps only the number at large text, and the class stands under it", () => {
    const day = state("a class runs, everything is new");
    const tree = show(day, { ...PHONE, fontScale: 1.35 });
    const face = tree.all().find((node) => node.props["accessibilityLabel"]);
    expect(cleanText(face ? textOf(face) : "")).not.toContain("Mathe");
    expect(tree.text()).toContain("Hörsaal 25, Kupferbau");
  });

  it("counts the days of the break, with today, the month's change and the day it goes on named", () => {
    const inside = cleanText(textOf(first(state("the Christmas break"))));
    for (const words of [
      "heute",
      "25",
      "31",
      "1. Jan",
      "7. Jan",
      "14",
      "Tage",
      "Weihnachtspause",
      "weiter am Do 07.01.",
    ])
      expect(inside).toContain(words);
  });

  it("names the months over the weeks between two semesters", () => {
    const inside = cleanText(textOf(first(state("between two semesters"))));
    for (const words of ["heute", "Sep", "Okt", "Nov"]) expect(inside).toContain(words);
  });

  it("counts to an exam far ahead by the exam's name, not as the end of the break", () => {
    const day = state("the Christmas break");
    const exam = state("an exam today").lead;
    const inside = cleanText(textOf(first({ ...day, lead: exam })));
    expect(inside).toContain("Klausur");
    expect(inside).not.toContain("Weihnachtspause");
  });
});

describe("under the face", () => {
  it("doesn't list the classes after a break beside the first", () => {
    const day = state("the Christmas break");
    const later = state("a class runs, everything is new").later;
    expect(show({ ...day, later, news: [], changes: null }).text()).not.toContain("fällt aus");
  });

  it("counts the changes that have no room by name", () => {
    const day = state("a class runs, everything is new");
    const [item] = day.news;
    if (!item) throw new Error("no change");
    const news = Array.from({ length: 6 }, (_, i) => ({ ...item, key: String(i), date: "2026-11-20", when: "Fr" }));
    const all = facts({ ...day, news });
    expect(all).toContain("3 weitere Änderungen");
    expect(all.match(/Fr Jahresabschluss fällt aus/g)).toHaveLength(3);
  });

  it("doesn't repeat a change the drawn day's own entry says", () => {
    const text = show(state("the first class is an hour away, one fell out")).text();
    expect(text.match(/Jahresabschluss/g)).toHaveLength(1);
  });

  it("shows a change of another class on the day after a break, whose classes it doesn't list", () => {
    const day = state("the Christmas break");
    const later = state("a class runs, everything is new").later.map((block) => ({ ...block, name: "Mikro II" }));
    const all = facts({ ...day, later, blocks: [...day.blocks, ...later] });
    expect(all).toContain("Do 07.01. Mikro II fällt aus");
  });

  it("says what is done once nothing of today's plan is left, not that no time is", () => {
    const day = state("a class runs, everything is new");
    const text = show({ ...day, learn: day.learn && { ...day.learn, open: 0, spent: 25, value: "geschafft" } }).text();
    expect(text).toContain("0:25Std. abgehakt");
    expect(text).not.toContain("0:00Std.");
  });

  it("names no group while the student's own isn't known", () => {
    const text = show(state("the student's group isn't known")).text();
    expect(text).toContain("je nach Gruppe");
    expect(text).not.toContain("Gruppe 2");
  });
});
