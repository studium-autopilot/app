import { describe, expect, it } from "vitest";
import { textWidth } from "../../../../ui/text";
import type { Block, Day } from "../dayTypes";
import { dayStates } from "../testing/dayStates";
import { dayRows, monthRows, spokenCalendar } from "./calendar";
import { programmeOf } from "./programmeRows";
import { isPast, ribbonOf } from "./ribbon";
import { datesOf, figuresOf } from "./waits";

const STATES = dayStates();
const state = (name: string) => STATES[name] as Day;
const PHONE = { width: 370, meta: 1, small: 1 };
const RUNNING = state("a class runs, everything is new");
const EVENING = state("the evening before");
const BREAK = state("the Christmas break");

const at = (hour: number, minute = 0) => hour * 60 + minute;
const block = (key: string, start: number, end: number, over: Partial<Block> = {}): Block => ({
  ...(EVENING.lead as Block),
  key,
  name: "Mathe",
  start,
  end,
  door: { building: "Kupferbau", label: "Hörsaal", number: "21" },
  before: null,
  place: "Kupferbau, Hörsaal 21",
  state: null,
  was: null,
  off: false,
  unsure: false,
  ...over,
});
const tomorrow = (blocks: Block[], over: Partial<Day> = {}): Day => ({
  ...EVENING,
  blocks,
  lead: blocks[0] ?? null,
  later: blocks.slice(1),
  ...over,
});

describe("the ribbon", () => {
  it("keeps every word inside its cell and every time clear of the next", () => {
    for (const width of [296, 343, 370])
      for (const scale of [1, 1.35])
        for (const day of Object.values(STATES)) {
          const ribbon = ribbonOf(day, { width, meta: scale, small: scale });
          if (!ribbon) continue;
          for (const cell of ribbon.cells) {
            expect(cell.left + cell.width).toBeLessThanOrEqual(width);
            expect(textWidth(cell.name ?? "", "semibold", 13 * scale)).toBeLessThanOrEqual(cell.width - 10);
            expect(textWidth(cell.second ?? "", "regular", 12 * scale)).toBeLessThanOrEqual(cell.width - 10);
          }
          let taken = -1;
          for (const { left, text } of ribbon.times) {
            expect(left).toBeGreaterThan(taken);
            taken = left + textWidth(text, "regular", 12 * scale);
          }
          expect(taken).toBeLessThanOrEqual(width);
        }
  });

  it("leaves a time out rather than set two on each other", () => {
    const blocks = [block("a", at(8), at(8, 30)), block("b", at(8, 30), at(9)), block("c", at(16), at(18))];
    expect(ribbonOf(tomorrow(blocks), PHONE)?.times.map((item) => item.text)).toEqual(["08:00", "16:00"]);
  });

  it("gives a class alone in its hours the height of two lanes at most, down on the axis", () => {
    const parallel = [0, 1, 2, 3].map((i) => block(`p${i}`, at(12), at(14)));
    const ribbon = ribbonOf(tomorrow([block("alone", at(8), at(10)), ...parallel]), PHONE);
    const alone = ribbon?.cells.find((cell) => cell.block.key === "alone");
    expect(alone?.height).toBeLessThan((ribbon?.height ?? 0) * 0.6);
    expect((alone?.top ?? 0) + (alone?.height ?? 0)).toBe(ribbon?.height);
  });

  it("says a parallel class's own time where it begins later", () => {
    const ribbon = ribbonOf(tomorrow([block("a", at(10), at(12)), block("b", at(10, 15), at(12, 15))]), PHONE);
    expect(ribbon?.cells.map((cell) => cell.second)).toEqual(["HS 21", "10:15 HS 21"]);
  });

  it("puts 'je nach Gruppe' over a stretch only where it holds for all of it", () => {
    const unsure = block("u", at(10), at(12), { unsure: true });
    const all = ribbonOf(tomorrow([unsure, block("late", at(16), at(18))]), PHONE);
    expect(all?.unsure).toHaveLength(1);
    // Beside a certain class it stands behind its own cell, and without room there in a line of its own.
    const mixedDay = tomorrow([block("sure", at(10), at(12)), unsure, block("late", at(16), at(18))]);
    const mixed = ribbonOf(mixedDay, PHONE);
    expect(mixed?.unsure).toHaveLength(0);
    expect(mixed?.cells.filter((cell) => cell.aside).map((cell) => cell.block.key)).toEqual(["u"]);
    const tightDay = tomorrow([block("sure", at(10), at(12)), unsure, block("late", at(12), at(14))]);
    const tight = ribbonOf(tightDay, PHONE);
    expect(tight?.cells.some((cell) => cell.aside)).toBe(false);
    expect(programmeOf(tightDay, tight).map((row) => [row.block.key, row.notes])).toEqual([["u", ["je nach Gruppe"]]]);
  });

  it("never sets 'je nach Gruppe' twice into each other, nor over a certain class between two unsure ones", () => {
    const unsure = { unsure: true };
    // The last class is narrower than the words over it, so they begin before it and reach the one before.
    const close = tomorrow([
      block("early", at(10), at(12)),
      block("a", at(14), at(16), unsure),
      block("b", at(16, 15), at(17, 45), unsure),
    ]);
    const [one, ...more] = ribbonOf(close, PHONE)?.unsure ?? [];
    expect(more).toEqual([]);
    expect((one?.left ?? 0) + (one?.width ?? 0)).toBeGreaterThan(360);
    const between = tomorrow([
      block("a", at(8), at(9), { ...unsure, name: "Bio" }),
      block("sure", at(9), at(10), { name: "Bio" }),
      block("b", at(10), at(11), { ...unsure, name: "Bio" }),
      block("late", at(14), at(16)),
    ]);
    const ribbon = ribbonOf(between, PHONE);
    expect(ribbon?.unsure).toHaveLength(1);
    expect(programmeOf(between, ribbon).map((row) => row.block.key)).toEqual(["b"]);
  });

  it("names a room's building where its number alone could be anywhere, in the cell or in a line of its own", () => {
    const raum = { door: { building: "Brechtbau", label: "Raum", number: "037" }, place: "Brechtbau, Raum 037" };
    const wide = tomorrow([block("a", at(8), at(10)), block("raum", at(10), at(14), raum)]);
    expect(ribbonOf(wide, PHONE)?.cells[1]?.second).toBe("Raum 037, Brechtbau");
    expect(programmeOf(wide, ribbonOf(wide, PHONE))).toEqual([]);
    const narrow = tomorrow([block("a", at(8), at(16)), block("raum", at(16), at(18), raum)]);
    expect(programmeOf(narrow, ribbonOf(narrow, PHONE))).toMatchObject([{ room: "Raum 037", building: "Brechtbau" }]);
    const hall = tomorrow([block("a", at(8), at(16)), block("hall", at(16), at(18))]);
    expect(programmeOf(hall, ribbonOf(hall, PHONE))).toEqual([]);
  });

  it("tells an exercise from the lecture of the same name, with its group in a line", () => {
    const exercise = { kind: "Übung", group: "Gruppe 4" };
    const day = tomorrow([block("a", at(8), at(10)), block("ex", at(10), at(14), exercise)]);
    expect(ribbonOf(day, PHONE)?.cells.map((cell) => cell.second)).toEqual(["HS 21", "HS 21, Übung Gruppe 4"]);
    expect(programmeOf(day, ribbonOf(day, PHONE))).toEqual([]);
    const narrow = tomorrow([block("a", at(8), at(16)), block("ex", at(16), at(17, 30), exercise)]);
    expect(programmeOf(narrow, ribbonOf(narrow, PHONE)).map((row) => row.notes)).toEqual([["Übung Gruppe 4"]]);
    const off = tomorrow([block("a", at(8), at(10)), block("ex", at(10), at(14), { ...exercise, off: true })]);
    expect(programmeOf(off, ribbonOf(off, PHONE)).map((row) => row.notes)).toEqual([["Übung Gruppe 4", "fällt aus"]]);
  });

  it("ends the axis with the last class's end, unless nobody published it", () => {
    const last = (over: Partial<Block>) =>
      ribbonOf(tomorrow([block("a", at(8), at(10)), block("b", at(14), at(16), over)]), PHONE)?.ends?.text;
    expect(last({})).toBe("16:00");
    expect(last({ ends: false })).toBeUndefined();
  });

  it("never calls an exam without an hour over", () => {
    const today = tomorrow([], { date: EVENING.today, minute: at(23) });
    expect(isPast(today, block("exam", 0, 120, { timed: false }))).toBe(false);
    expect(isPast(today, block("over", at(8), at(10)))).toBe(true);
  });

  it("shows the wait before a class only while it leaves the classes room", () => {
    const today = (minute: number, blocks: Block[]) =>
      ribbonOf(tomorrow(blocks, { date: EVENING.today, minute, moment: "today" }), PHONE);
    const two = [block("a", at(14), at(16)), block("b", at(16), at(18))];
    expect(today(at(13), two)?.now).toBe(0);
    expect(today(at(7), two)?.now).toBeNull();
    expect(today(at(7), two.slice(0, 1))?.now).toBe(0);
  });

  it("stays away for another day's only class, which the field names already", () => {
    expect(ribbonOf(tomorrow([block("a", at(10), at(12))]), PHONE)).toBeNull();
  });
});

describe("the programme under it", () => {
  it("lists only what the cells can't say: a changed room with the old one, no room left for the name", () => {
    const moved = block("moved", at(12), at(14), {
      state: "Raum geändert",
      before: { building: "Neue Aula", label: "Hörsaal", number: "10" },
    });
    const short = block("short", at(14), at(14, 15));
    const day = tomorrow([block("a", at(8), at(10)), block("said", at(10), at(12)), moved, short]);
    const rows = programmeOf(day, ribbonOf(day, PHONE));
    expect(rows.map((row) => row.block.key)).toEqual(["moved", "short"]);
    expect(rows[0]?.notes).toEqual(["Raum geändert", "statt Neue Aula, HS 10"]);
  });

  it("names what fell out today while the field is about another day", () => {
    const gone = block("gone", at(18), at(20), { off: true, door: null, place: null });
    const day = { ...tomorrow([block("a", at(8), at(10)), block("b", at(10), at(12))]) };
    const rows = programmeOf({ ...day, later: [gone, ...day.later] }, ribbonOf(day, PHONE));
    expect(rows.map((row) => [row.block.key, row.time, row.notes])).toEqual([
      ["gone", "18:00", ["heute", "fällt aus"]],
    ]);
  });

  it("has every class still ahead where the text is too large for a ribbon", () => {
    const rows = programmeOf(RUNNING, null);
    expect(rows).toHaveLength(RUNNING.blocks.filter((item) => item.start > RUNNING.minute).length);
  });
});

describe("the break's calendar", () => {
  const cells = (day: Day, extend = true) => (dayRows(day, extend) ?? []).flat();
  const marked = (day: Day) =>
    cells(day).flatMap((cell) => (cell?.mark ? [`${cell.date.slice(5)} ${cell.words[0] ?? ""}`] : []));

  it("marks today and the day it goes on, by a word in the day", () => {
    expect(marked(BREAK)).toEqual(expect.arrayContaining(["12-24 heute", "01-07 weiter"]));
    expect(cells(BREAK).slice(0, 3)).toEqual([null, null, null]);
  });

  it("goes on for the exam just after the break, not on a short phone, and never past four weeks", () => {
    const exam = (date: string) => ({ ...BREAK, exam: { ...RUNNING.exam, date } }) as Day;
    expect(dayRows(BREAK, true)).toHaveLength(3);
    expect(dayRows(exam("2027-01-14"), true)).toHaveLength(4);
    expect(dayRows(exam("2027-01-14"), false)).toHaveLength(3);
    expect(dayRows(exam("2027-01-30"), true)).toHaveLength(3);
  });

  it("draws the weeks between two semesters by month, all of them", () => {
    const day = state("between two semesters");
    expect(dayRows(day, true)).toBeNull();
    const rows = monthRows(day);
    expect(rows[0]).toMatchObject({
      month: "Aug",
      weeks: [{ span: "17.–23.", mark: "today" }, { span: "24.–30." }, {}],
    });
    expect(rows.flatMap((row) => row.weeks)).toHaveLength(day.weeks.length);
    expect(Math.max(...rows.map((row) => row.weeks.length))).toBeLessThanOrEqual(5);
  });

  it("is told in a sentence, by date", () => {
    const due = BREAK.horizon.map((item) => ({ ...item, due: item.date === "2026-12-29" }));
    const day: Day = {
      ...BREAK,
      horizon: due,
      dayOf: (date) => due.find((item) => item.date === date) ?? BREAK.dayOf(date),
    };
    expect(spokenCalendar(day, true)).toBe(
      `Kalender: Do 07.01. Mathe, Mo 18.01. ${BREAK.deadline?.title}, Sa 30.01. ${BREAK.exam?.title}, weitere Fristen Di 29.12.`,
    );
  });
});

describe("under the poster", () => {
  it("gives both dates one form, day and month, the sooner first, the weekday in the line under it", () => {
    const [first, second] = datesOf(RUNNING);
    expect(first?.number).toEqual({ day: "18", month: "Nov" });
    expect(first?.line).toBe("Mi, morgen, 12:00");
    expect(second?.number).toEqual({ day: "30", month: "Jan" });
  });

  it("says of a window that it runs, or when it opens", () => {
    const window = (when: string) =>
      datesOf({ ...RUNNING, deadline: RUNNING.deadline && { ...RUNNING.deadline, when } })[0]?.line;
    expect(window("läuft · bis Mi 18.11. · 12:00")).toBe("läuft, Mi, morgen, 12:00");
    expect(window("öffnet morgen, 16:00 · bis Mi 18.11.")).toBe("öffnet morgen, 16:00, Mi, morgen, 12:00");
  });

  it("says once that nothing is loaded yet, not in every place", () => {
    const day = state("before the first data");
    expect(datesOf(day).map((item) => item.quiet)).toEqual(["Noch nicht geladen"]);
    expect(figuresOf(day)).toEqual([]);
  });

  it("counts what is left to learn in hours from sixty minutes on, and never as done", () => {
    const learn = (open: number, spent = 0) =>
      figuresOf({ ...RUNNING, learn: { open, spent, value: "x", go: () => undefined } }).find(
        (item) => item.key === "learn",
      );
    expect(learn(155)).toMatchObject({ value: "2:35", caption: "Std. zu lernen" });
    expect(learn(45)).toMatchObject({ value: "45", caption: "Min. zu lernen" });
    expect(learn(0, 30)).toMatchObject({ value: "geschafft", second: "30 Min. abgehakt" });
  });
});
