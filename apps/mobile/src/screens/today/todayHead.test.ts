import { describe, expect, it } from "vitest";
import { displayWidth, textWidth, UNSEEN } from "../../ui/textWidth";
import { dateForms, semesterForms, todayHead, type Head, type HeadInput } from "./todayHead";

const at = (hour: number, minute = 0) => hour * 60 + minute;
const NBSP = String.fromCharCode(0xa0);
/** The greeting on an iPad's line, where it always has room. */
const greeting = (minute: number, name?: string) => todayHead({ date: "2026-11-11", minute, name, width: 1326, greetingSize: 34, dateSize: 13, secondSize: 12 }).greeting;
/** A planned greeting read as one sentence, as VoiceOver reads the heading: "Guten Morgen, Maria Johanna Katharina". */
const sentence = (lines: string) => lines.replace(/-\n/g, "-").split(/\s+/).join(" ");

describe("greeting", () => {
  it("greets by the time of day as the plugin's dashboard does", () => {
    expect(greeting(at(4, 59))).toBe("Gute Nacht");
    expect(greeting(at(5))).toBe("Guten Morgen");
    expect(greeting(at(10, 59))).toBe("Guten Morgen");
    expect(greeting(at(11))).toBe("Guten Tag");
    expect(greeting(at(17, 59))).toBe("Guten Tag");
    expect(greeting(at(18))).toBe("Guten Abend");
    expect(greeting(at(23, 59))).toBe("Guten Abend");
  });

  it("adds the first name where there is one, else stands alone", () => {
    expect(greeting(at(14), "Philip")).toBe("Guten Tag, Philip");
    expect(greeting(at(14), "  ")).toBe("Guten Tag");
    expect(greeting(at(14))).toBe("Guten Tag");
  });

  it("keeps a name of two words together on the greeting's line, so it breaks only after the comma", () => {
    expect(greeting(at(14), " Anna  Lena ")).toBe(`Guten Tag, Anna${NBSP}Lena`);
  });
});

describe("dateForms and semesterForms", () => {
  it("offers the date from the full form down to digits", () => {
    expect(dateForms("2026-11-11")).toEqual(["Mittwoch, 11. November 2026", "Mittwoch, 11. November", "Mi, 11. November", "Mi, 11. Nov.", "Mi, 11.11."]);
    expect(dateForms("2026-05-07")[3]).toBe("Do, 7. Mai");
  });

  it("shortens the year of a winter semester only", () => {
    expect(semesterForms(1, "WS 2026/27")).toEqual(["1. FS · WS 2026/27", "1. FS · WS 26/27"]);
    expect(semesterForms(null, "SS 2027")).toEqual(["SS 2027"]);
  });
});

/** The head as `TodayGreeting` asks for it: the serif grows to 1.5×, the date to 2×, the semester to 1.6× (`Txt`'s limits). */
const input = (width: number, phone: boolean, scale: number, minute: number, name: string): HeadInput => ({
  date: "2026-11-11",
  minute,
  name,
  second: phone ? semesterForms(3, "WS 2026/27") : undefined,
  width,
  greetingSize: (phone ? 28 : 34) * Math.min(scale, 1.5),
  dateSize: 13 * Math.min(scale, 2),
  secondSize: 12 * Math.min(scale, 1.6),
});

/** The date's width by the same estimate, and each greeting line's room: beside the date for the lines it stands beside. */
const rooms = (head: Head, of: HeadInput) => {
  const side = Math.max(textWidth(head.date, "semibold", of.dateSize), head.second ? textWidth(head.second, "regular", of.secondSize) : 0);
  return { side, room: (line: number) => (line < head.beside ? of.width - 12 - side : of.width) };
};

describe("todayHead", () => {
  /** Philip's iPhone: 390 pt, 8 pt margins, the serif at 28 pt, the date at 13, the semester at 12. */
  const phone = { date: "2026-11-11", name: "Philip", second: semesterForms(1, "WS 2026/27"), width: 374, greetingSize: 28, dateSize: 13, secondSize: 12 };

  it("keeps greeting, name, date and study semester on one line pair of an iPhone", () => {
    expect(todayHead({ ...phone, minute: at(14) })).toEqual({ greeting: "Guten Tag, Philip", greetingSize: 28, date: "Mi, 11. November", second: "1. FS · WS 2026/27", beside: 1 });
    // A longer greeting takes the shorter date and semester forms first, then the point it still lacks.
    expect(todayHead({ ...phone, minute: at(8) })).toEqual({ greeting: "Guten Morgen, Philip", greetingSize: 27, date: "Mi, 11. Nov.", second: "1. FS · WS 26/27", beside: 1 });
  });

  it("gives the date its full form on an iPad, where the strip says the semester", () => {
    const head = todayHead({ date: "2026-11-11", minute: at(19), name: "Philip", width: 1336, greetingSize: 34, dateSize: 13, secondSize: 12 });
    expect(head).toEqual({ greeting: "Guten Abend, Philip", greetingSize: 34, date: "Mittwoch, 11. November 2026", second: null, beside: 1 });
  });

  it("keeps a long first name whole at 04:00 and 10:00 on an iPhone", () => {
    // The web harness drew "Gute Nacht, Alexan…" and "Guten Morgen, Alexan…" (17.11.): one average letter of 0.44 em left the
    // serif 10 % short, and the greeting had one line.
    const iphone = (minute: number) => todayHead(input(377, true, 1, minute, "Alexandra"));
    expect(iphone(at(4))).toEqual({ greeting: "Gute Nacht, Alexandra", greetingSize: 26, date: "Mi, 11. Nov.", second: "3. FS · WS 26/27", beside: 1 });
    expect(iphone(at(10))).toEqual({ greeting: "Guten Morgen,\nAlexandra", greetingSize: 28, date: "Mittwoch, 11. November", second: "3. FS · WS 2026/27", beside: 1 });
  });

  it("wraps after the comma rather than shrink the greeting below the eye's limit, so it keeps one size by the hour", () => {
    // Shrunk to 82 % instead, "Guten Abend, Alexandra" would stand at 23.5 pt on a 393-pt iPhone, under another page's 24-pt title.
    const at393 = (hour: number) => todayHead(input(377, true, 1, at(hour), "Alexandra"));
    expect([4, 10, 14, 20].map((hour) => [at393(hour).greeting, at393(hour).greetingSize])).toEqual([
      ["Gute Nacht, Alexandra", 26],
      ["Guten Morgen,\nAlexandra", 28],
      ["Guten Tag, Alexandra", 27],
      ["Guten Abend,\nAlexandra", 28],
    ]);
    // And a wider phone would draw it smaller than a narrower one: "Guten Morgen, Alexandra" at 23.5 pt on one line at 402 pt.
    expect(todayHead(input(386, true, 1, at(10), "Alexandra"))).toMatchObject({ greeting: "Guten Morgen,\nAlexandra", greetingSize: 28 });
  });

  it("breaks a long name between its words, never inside one", () => {
    // Joined as one word, the name would run over a 393-pt iPhone's line from AX1, and iOS would break it as "Katharin" / "a".
    expect(todayHead(input(377, true, 1.65, at(10), "Maria Johanna Katharina"))).toMatchObject({ greeting: "Guten Morgen,\nMaria Johanna\nKatharina", beside: 0 });
    // A double name after its hyphen, in a 320-pt window.
    expect(todayHead(input(304, true, 1.65, at(10), "Friedrich-Wilhelm"))).toMatchObject({ greeting: "Guten Morgen,\nFriedrich-\nWilhelm" });
  });

  it("gives the name's lines the whole line, as the date stands beside the greeting's first only", () => {
    // Broken at the date's column, a name wrapped with half the line empty beside it (review 22.11.): "Gute Nacht," / "Maria" /
    // "Johanna" / "Katharina" at 1.35× on a 393-pt iPhone, "Wolfgang" / "Amadeus" at 1.23×, "Friedrich-" / "Wilhelm" at 1.12×.
    expect(todayHead(input(377, true, 1.35, at(4), "Maria Johanna Katharina"))).toMatchObject({ greeting: "Gute Nacht,\nMaria Johanna\nKatharina", beside: 1 });
    expect(todayHead(input(377, true, 1.23, at(14), "Wolfgang Amadeus"))).toMatchObject({ greeting: "Guten Tag,\nWolfgang Amadeus", beside: 1 });
    expect(todayHead(input(359, true, 1.12, at(10), "Friedrich-Wilhelm"))).toMatchObject({ greeting: "Guten Morgen,\nFriedrich-Wilhelm", beside: 1 });
    expect(todayHead(input(359, true, 1, at(10), "Maria Johanna Katharina"))).toMatchObject({ greeting: "Guten Morgen,\nMaria Johanna Katharina", greetingSize: 28, beside: 1 });
    // Nor does a long single name send the date under the greeting any more: only "Guten Tag," has to fit beside it.
    expect(todayHead(input(359, true, 1.35, at(14), "Christophorus"))).toMatchObject({ greeting: "Guten Tag,\nChristophorus", date: "Mi, 11. November", beside: 1 });
  });

  it("puts every name line under the row where the date and the semester are taller than a greeting line", () => {
    // From AX1 on an iPhone they reach 3.75 to 7.6 pt below the greeting's first line. With the name's first line beside them,
    // "Marie-Christine" (310 pt) broke on a 377-pt line, "Marie-" over "Christine", and "Maria" stood over "Johanna Katharina"
    // (review 22.11.); Philip, 22.11.: the row as tall as the date, the name's lines under it.
    for (const scale of [1.786, 2.143, 3.143, 3.571]) {
      expect(todayHead(input(377, true, scale, at(14), "Marie-Christine")), `${scale}×`).toMatchObject({ greeting: "Guten Tag,\nMarie-Christine", beside: 1 });
      expect(todayHead(input(377, true, scale, at(14), "Maria Johanna Katharina")), `${scale}×`).toMatchObject({ greeting: "Guten Tag,\nMaria Johanna\nKatharina", beside: 1 });
    }
    expect(todayHead(input(414, true, 2.143, at(0), "Maria Johanna Katharina"))).toMatchObject({ greeting: "Gute Nacht,\nMaria Johanna\nKatharina", beside: 1 });
  });

  it("never draws the greeting smaller at a larger text size on an iPhone, from the default size up", () => {
    // The date grows to 2× and the serif stops at 1.5×, so a greeting that shrank beside the date would get smaller ("Guten Abend,
    // Philip" 37.8 pt at 1.35× and 35 at 1.65× on a 402-pt iPhone, shrunk to 82 %); wrapping first keeps it growing.
    for (const window of [375, 390, 393, 402, 414, 428, 430, 440]) {
      for (const hour of [0, 5, 11, 18]) {
        // The repo's factors for body text, with iOS's own (1.786 … 3.571, React Native's `fontScale` for AX1–AX5) among them:
        // while the name's first line stood beside a date taller than it, "Maximilian" and "Konstantinos" shrank by up to 3 pt from
        // AX1 to AX2.
        for (const name of ["", "Philip", "Alexandra", "Maximilian", "Konstantinos", "Anna Lena", "Friedrich-Wilhelm", "Maria Johanna Katharina"]) {
          let before = 0;
          for (const scale of [1, 1.12, 1.23, 1.35, 1.65, 1.786, 1.94, 2.143, 2.35, 2.643, 2.76, 3.12, 3.143, 3.571]) {
            const size = todayHead(input(window - 16, true, scale, at(hour), name)).greetingSize;
            expect(size, `${window} pt, ${scale}×, ${hour}:00, "${name}"`).toBeGreaterThanOrEqual(before);
            before = size;
          }
        }
      }
    }
  });

  it("moves the name under the greeting rather than dropping it, at a larger text size", () => {
    const head = todayHead({ ...phone, minute: at(19), greetingSize: 37.8, dateSize: 17.55, secondSize: 16.2 });
    expect(head.greeting).toBe("Guten Abend,\nPhilip");
    expect(head.beside).toBe(1);
  });

  it("moves the date under the greeting at the largest text sizes, where beside it the greeting would shrink too far", () => {
    expect(todayHead(input(377, true, 3.12, at(10), "Alexandra"))).toEqual({
      greeting: "Guten Morgen,\nAlexandra",
      greetingSize: 42,
      date: "Mittwoch, 11. November",
      second: "3. FS · WS 2026/27",
      beside: 0,
    });
  });

  it("plans every head within its width, with the name whole, at any hour and text size from an iPhone SE to an iPad", () => {
    const devices = [
      [304, true],
      [359, true],
      [377, true],
      [384, true],
      [414, true],
      [780, false],
      [1326, false],
    ] as const;
    const names = ["", "Philip", "Åsa", "Siobhán", "Alexandra", "Maximilian", "Bartholomäus", "Christophorus", "Anna Lena", "Friedrich-Wilhelm", "Wolfgang Amadeus", "Maria Johanna Katharina"];
    for (const [width, phone] of devices) {
      for (const scale of [1, 1.35, 2, 3.12]) {
        for (const hour of [0, 4, 5, 10, 11, 17, 18, 23]) {
          for (const name of names) {
            const of = input(width, phone, scale, at(hour), name);
            const head = todayHead(of);
            const where = `${width} pt, ${scale}×, ${hour}:00, "${name}"`;
            // Within its width, every line of it, so iOS never has to break a word of the name; a word on a line of its own with
            // 2 % to spare, as its estimate runs up to 1 % short of the font ("Maria").
            const { side, room } = rooms(head, of);
            head.greeting.split("\n").forEach((line, i) => {
              expect(displayWidth(line, head.greetingSize) * (/ |-./.test(line) ? 1 : 1.02), `${where}, line ${i}`).toBeLessThanOrEqual(room(i));
            });
            if (!head.beside) expect(side, where).toBeLessThanOrEqual(width);
            expect(sentence(head.greeting), where).toBe(sentence(greeting(at(hour), name)));
            // No smaller than the eye sees, so the greeting keeps one size by the hour and by the phone.
            expect(head.greetingSize, where).toBeGreaterThanOrEqual(of.greetingSize * UNSEEN);
          }
        }
      }
    }
  });
});
