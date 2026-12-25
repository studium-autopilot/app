import { describe, expect, it } from "vitest";
import { dayStates } from "../testing/dayStates";
import type { Block, Day } from "../dayTypes";
import { countLabels, countMarks, firstHour, handMarks, hourMarks, labelAt, figuresOf, type RingPaint } from "./marks";
import { captionOf, centreFit, centreWords, nameLines } from "./centre";
import { doorName, entriesOf } from "./entryList";

const same = (colour: string) => colour;
const PAINT: RingPaint = {
  rail: "rail",
  amber: "amber",
  exam: "exam",
  now: "now",
  plain: "plain",
  lift: same,
  past: (colour) => `past ${colour}`,
};
const SIZE = 312;
const states = dayStates();
const day = states["a class runs, everything is new"] as Day;
const block = day.blocks[0] as Block;
const at = (start: number, end: number): Block => ({ ...block, key: `${start}`, start, end, off: false, colour: "c" });

describe("the hours' ring", () => {
  it("runs from 8 to 20, and turns to a class before or after them or to an early now", () => {
    expect(firstHour({ ...day, blocks: [at(600, 720)] })).toBe(480);
    expect(firstHour({ ...day, blocks: [at(420, 480)] })).toBe(420);
    expect(firstHour({ ...day, blocks: [at(18 * 60, 21 * 60 + 15)] })).toBe(600);
    expect(firstHour({ ...day, blocks: [at(600, 720)], minute: 450 })).toBe(420);
    expect(firstHour({ ...day, blocks: [at(600, 720)], minute: 90 })).toBe(480);
  });

  it("gives a class a tick for every five minutes, pale once they are over", () => {
    const marks = hourMarks({ ...day, blocks: [at(600, 720)], minute: 660 }, SIZE, PAINT);
    expect(marks.filter((mark) => mark.colour === "c")).toHaveLength(12);
    expect(marks.filter((mark) => mark.colour === "past c")).toHaveLength(12);
  });

  it("points the hand at now, and not into a day that isn't today", () => {
    const [hand] = handMarks({ ...day, deadline: null, minute: 900 }, SIZE, PAINT);
    expect(hand?.angle).toBe(90);
    expect(handMarks({ ...day, deadline: null, away: 1 }, SIZE, PAINT)).toEqual([]);
  });
});

describe("the days' ring", () => {
  const pause = states["the Christmas break"] as Day;

  it("shows a day with a deadline in amber and another deadline as one tick", () => {
    const horizon = pause.horizon.map((item, i) => ({ ...item, deadline: i === 2, due: i === 5, exam: false }));
    const marks = countMarks({ ...pause, horizon }, SIZE, 1, PAINT);
    const amber = marks.flatMap((mark, i) => (mark.colour === "amber" ? [Math.floor(i / 6)] : []));
    expect(amber).toEqual([2, 2, 2, 2, 2, 2, 5]);
  });

  it.each([1, 1.35, 1.6])("lets no two of its figures overlap at text scale %s", (scale) => {
    for (const drawn of [pause, states["between two semesters"] as Day]) {
      const placed = countLabels(drawn, SIZE, scale, PAINT).map((label) => ({
        ...labelAt(label, figuresOf(SIZE, scale)),
        width: label.width,
        text: label.text,
      }));
      expect(placed.map(({ text }) => text)).toContain("heute");
      expect(placed.at(-1)?.text).toMatch(/^\d+\. (Jan|Nov)$/);
      for (const [i, one] of placed.entries())
        for (const other of placed.slice(i + 1))
          expect(
            Math.abs(one.x - other.x) >= (one.width + other.width) / 2 || Math.abs(one.y - other.y) >= 12 * scale,
          ).toBe(true);
    }
  });
});

it("shortens the day it goes on to its number where its month has no room beside 'heute'", () => {
  const pause = states["the Christmas break"] as Day;
  const horizon = [...pause.horizon.slice(0, -1), ...pause.horizon].map((item, i, all) => ({
    ...item,
    back: i === all.length - 1,
  }));
  expect(countLabels({ ...pause, horizon }, 240, 1, PAINT).at(-1)?.text).toBe("7");
});

describe("the entries", () => {
  const colours = { amber: "amber", exam: "exam" };

  it("never names a 'Raum' without its building, which a lecture hall can do without", () => {
    const [micro, group] = entriesOf(day, colours)[0] ?? [];
    expect(micro?.beside).toEqual(["Raum 037, Brechtbau"]);
    expect(group?.beside).toEqual(["HS 21, Kupferbau", "HS 21"]);
    expect(doorName({ building: null, label: null, number: "online" })).toBe("online");
  });

  it("puts what comes after a break in the order of its dates", () => {
    const pause = states["the Christmas break"] as Day;
    const deadline = pause.deadline && { ...pause.deadline, date: "2027-01-12", when: "Di 12.01. · in 19 Tagen" };
    const [group] = entriesOf({ ...pause, deadline }, colours);
    expect(group?.slice(0, 3).map(({ when }) => when)).toEqual(["Do 07.01.", "Di 12.01.", "Sa 30.01."]);
  });

  it("says of a window until when it is open, and that it is", () => {
    const pause = states["the Christmas break"] as Day;
    const deadline = pause.deadline && { ...pause.deadline, when: "läuft · bis Mo 18.01. · 12:00" };
    const due = entriesOf({ ...pause, deadline }, colours)[0]?.find(({ label }) => label.startsWith("Nächste Frist"));
    expect(due).toMatchObject({ when: "bis Mo 18.01.", beside: ["12:00"], notes: [{ text: "läuft" }] });
  });

  it("says once that a window's end is a guess", () => {
    const pause = states["the Christmas break"] as Day;
    const when = "läuft · bis Mo 18.01. · 12:00 · geschätzt";
    const deadline = pause.deadline && { ...pause.deadline, when, guess: "geschätzt" };
    const due = entriesOf({ ...pause, deadline }, colours)[0]?.find(({ label }) => label.startsWith("Nächste Frist"));
    expect(due).toMatchObject({ beside: ["12:00"], notes: [{ text: "läuft, geschätzt" }] });
  });

  it("says until when a class beside the lead runs, but no end that nobody published", () => {
    const when = (ends: boolean) =>
      entriesOf({ ...day, beside: [{ ...at(600, 720), key: "beside", ends }], later: [] }, colours)[0]?.[0]?.when;
    expect(when(true)).toBe("bis 12:00");
    expect(when(false)).toBe("10:00");
  });

  it("tells an exercise from the lecture of the same name", () => {
    const notes = (over: Partial<Block>) =>
      entriesOf({ ...day, beside: [], later: [{ ...at(900, 960), state: null, chat: null, ...over }] }, colours)[0]?.[0]
        ?.notes;
    expect(notes({ kind: "Übung", group: "Gruppe 4" })).toEqual([{ text: "Übung Gruppe 4", tone: "quiet" }]);
    expect(notes({ kind: "Vorlesung" })).toEqual([]);
  });

  it("puts the deadline before other days' changes on a low phone with a full day", () => {
    const place = (low: boolean) =>
      entriesOf(day, colours, low)
        .flat()
        .findIndex(({ label }) => label.startsWith("Nächste Frist"));
    expect(place(false)).toBe(7);
    expect(place(true)).toBe(3);
  });

  it("closes two rows left half open to one", () => {
    const quiet = { ...day, news: [], beside: [], later: day.later.slice(0, 1), changes: null, exam: null };
    expect(entriesOf(quiet, colours).map((group) => group.length)).toEqual([2]);
  });

  it("says 'heute' of a class that fell out today under a lead of tomorrow", () => {
    const tomorrow = states["the evening before"] as Day;
    const off = { ...block, key: "gone", start: 14 * 60, off: true };
    const [entry] = entriesOf({ ...tomorrow, later: [...tomorrow.later, off] }, colours)[0] ?? [];
    expect(entry).toMatchObject({ when: "heute", beside: ["14:00 fällt aus"] });
  });
});

describe("the words in the face", () => {
  it("have the class's kind and hours under them, and no end that nobody published", () => {
    const caption = (over: Partial<Block>) => captionOf({ ...day, lead: { ...at(600, 720), kind: "Übung", ...over } });
    expect(caption({ group: "Gruppe 4" })).toBe("Übung Gruppe 4, 10:00 bis 12:00");
    expect(caption({ group: "Gruppe 4", unsure: true })).toBe("Übung, 10:00 bis 12:00");
    expect(caption({ ends: false })).toBe("Übung, 10:00");
  });

  const words = centreWords(day);

  it("keeps them inside at the usual text size, on the smallest face too, and not at large text", () => {
    for (const size of [240, 262, 312]) {
      expect(centreFit(words, size, 1)).not.toBeNull();
      expect(centreFit(centreWords(states["the Christmas break"] as Day), Math.max(262, size), 1)).not.toBeNull();
    }
    expect(centreFit(words, 312, 1.35)).toBeNull();
  });

  it("breaks a long name between words, and sends what has no room under the face", () => {
    const long = { ...words, name: "Ringvorlesung Nachhaltigkeit" };
    expect(nameLines(long.name, 370, 25)).toEqual([long.name]);
    expect(centreFit(long, 312, 1)?.lines).toEqual(["Ringvorlesung", "Nachhaltigkeit"]);
    expect(centreFit(long, 240, 1)).toBeNull();
    expect(centreFit({ ...words, place: "Wirtschaftswissenschaftliches Seminar" }, 312, 1)).toBeNull();
  });
});
