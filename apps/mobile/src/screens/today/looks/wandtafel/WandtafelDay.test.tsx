import { expect, it, vi } from "vitest";
import { cleanText, press, renderUi, type RenderOptions } from "../../../../ui/testing/renderUi";
import type { Day } from "../dayTypes";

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
vi.mock("../../../model/useNow", () => ({ useNow: () => ({ today: "2026-11-17", now: { minute: 660 }, ms: 0 }) }));
vi.mock("../../../../state/store", async () => {
  const { inputAt } = await import("../testing/dayStates");
  const { study, timetable } = inputAt("2026-11-17", 660);
  return {
    shallowEqual: Object.is,
    useSnapshotSelector: (select: (s: unknown) => unknown) => select({ study, timetable, courseGroups: [] }),
  };
});

import { Txt } from "../../../../ui";
import { dayStates, opened } from "../testing/dayStates";
import { newsBelow } from "./notes";
import { WandtafelDay } from "./WandtafelDay";

const states = dayStates();
const SIZES: Record<string, RenderOptions> = {
  "an iPhone": { width: 402, height: 874 },
  "the lowest iPhone": { width: 375, height: 667 },
  "320 pt": { width: 320, height: 568 },
  "large text": { width: 402, height: 874, fontScale: 1.35 },
  "the largest text": { width: 402, height: 874, fontScale: 3.1 },
};

function draw(day: Day, size: RenderOptions = {}, week = true) {
  const tree = renderUi(
    <WandtafelDay
      day={day}
      greeting={<Txt>Guten Tag</Txt>}
      name={undefined}
      semester={[]}
      week={week ? <Txt>Die ganze Woche</Txt> : null}
      onField={() => undefined}
    />,
    { width: 402, height: 874, ...size },
  );
  const labels = tree.all().flatMap((node) => {
    const label = node.props["accessibilityLabel"];
    return typeof label === "string" ? [cleanText(label)] : [];
  });
  return { tree, labels, all: `${tree.text()} | ${labels.join(" | ")}` };
}

const state = (name: string): Day => {
  const day = states[name];
  if (!day) throw new Error(`no state "${name}"`);
  return day;
};

for (const [where, size] of Object.entries(SIZES))
  it.each(Object.entries(states))(`says every fact on ${where}: %s`, (_, day) => {
    const { all, labels, tree } = draw(day, size);
    const text = tree.text();
    const says = (fact: string | null | undefined) => {
      if (fact) expect(all).toContain(cleanText(fact));
    };
    expect(all).not.toMatch(/undefined|NaN|null/);
    if (day.lead) {
      says(day.big.value);
      says(day.lead.name);
      expect(labels.some((label) => label.includes(cleanText(day.lead?.spoken ?? "")))).toBe(true);
      if (day.lead.door) expect(text).toContain(day.lead.door.number);
      if (day.moment !== "far")
        for (const block of day.blocks) {
          expect(labels.some((label) => label.includes(cleanText(block.spoken)))).toBe(true);
          // The rooms still to come are read, not only heard.
          if (block.door && !(day.away === 0 && block.end <= day.minute)) expect(text).toContain(block.door.number);
        }
    }
    says(day.pause);
    says(day.age?.text);
    says(day.test?.title);
    says(day.deadline?.guess);
    for (const due of day.registrations) {
      says(due.what);
      says(due.left);
    }
    for (const one of day.news) {
      expect(all).toMatch(new RegExp(one.name.slice(0, 5)));
      if (one.more) says(one.more);
    }
    says(day.changes ? String(day.changes.count) : null);
    says(day.changes?.spoken);
    if (day.deadline) for (const fact of [day.deadline.title, day.deadline.when]) says(fact);
    else says(day.noDeadline.value);
    if (day.exam) for (const fact of [day.exam.title, day.exam.when, day.exam.guess]) says(fact);
    else says(day.noExam?.value);
    if (day.cards.count) expect(text).toMatch(new RegExp(`${day.cards.count} ?Karten? fällig`));
    if (day.documents) expect(text).toMatch(new RegExp(`${day.documents.count} ?neu in ILIAS`));
    if (day.learn) expect(text).toMatch(/lernen|eingeplant|Lernplan/);
    says(day.empty?.title);
    says(day.empty?.meta);
    says(day.login?.text);
    if (day.login)
      for (const label of [day.login.button, ...(day.login.later ? ["Später"] : [])]) expect(labels).toContain(label);
    expect(labels.some((label) => /Stundenplan/.test(label))).toBe(true);
  });

it("puts registrations about to close before everything else on the board", () => {
  const day = state("the registration closes soon");
  const { labels } = draw(day);
  expect(day.registrations.length).toBeGreaterThan(0);
  expect(labels[0]).toContain(day.registrations[0]?.what);
});

it("keeps the classes of a day two weeks away out of the break, but names the day it goes on", () => {
  const text = draw(state("the Christmas break")).tree.text();
  expect(text).toContain("Weihnachtspause");
  expect(text).toMatch(/08:00 Mathe/);
  expect(text).not.toMatch(/08:00–10:00/);
});

it("writes a later week's change under the week and the drawn week's in its day", () => {
  const text = draw(state("a class runs, everything is new")).tree.text();
  expect(text).toMatch(/Do 07\.01\. ?Mikro II ?fällt aus/);
  expect(text).not.toMatch(/heute ?Jahresabschluss ?fällt aus/);
});

it("says of a change on more days than the week shows that there are more", () => {
  const { news, blocks } = state("a class runs, everything is new");
  const [law] = news;
  if (!law) throw new Error("no news");
  const days = [{ date: law.date, blocks, free: null }];
  expect(newsBelow([law], days)).toEqual([]);
  const more = { ...law, more: "+ 3 Termine" };
  expect(newsBelow([more], days)).toEqual([more]);
});

it("says once that nothing is loaded yet", () => {
  const ledge = draw(state("before the first data")).tree.text();
  expect(ledge).toContain("Fristen, Prüfungen und Lernplan");
  expect(ledge).not.toContain("Nächste Frist");
});

it("has no way to the usual week where the exams' card stands in its place", () => {
  const { labels } = draw(state("an exam today"), {}, false);
  expect(labels.some((label) => /Stundenplan/.test(label))).toBe(false);
});

it("opens what each part speaks of", () => {
  const { tree } = draw(state("a class runs, everything is new"));
  opened.length = 0;
  for (const node of tree.findAllByRole("button"))
    if (!/Stundenplan/.test(String(node.props["accessibilityLabel"]))) press(node);
  for (const what of ["math", "micro", "ilias:sheet", "changes", "documents", "plan", "cards"])
    expect(opened).toContain(what);
});

it("names the next deadline over the week where the week pushes the ledge off the first screen", () => {
  const over = (size: RenderOptions) => {
    const { labels } = draw(state("a class runs, everything is new"), size);
    return labels.filter((label) => label.startsWith("Nächste Frist: Abgabe")).length;
  };
  expect(over({ width: 402, height: 874 })).toBe(1);
  expect(over({ width: 320, height: 568 })).toBe(2);
  expect(over({ width: 402, height: 874, fontScale: 1.35 })).toBe(2);
});

it("names a test of this week there too", () => {
  const over = (size: RenderOptions) =>
    draw(state("a test tomorrow, and a deadline from the chat"), size).labels.filter((label) =>
      label.startsWith("Zwischentest 3"),
    ).length;
  expect(over({ width: 402, height: 874 })).toBe(1);
  expect(over({ width: 320, height: 568 })).toBe(2);
});
