import { describe, expect, it } from "vitest";
import { displayWidth, textWidth } from "../../ui/text";
import { semesterForms, todayHead, type HeadInput } from "./todayHead";

const phone = (over: Partial<HeadInput> = {}): HeadInput => ({
  date: "2026-11-16",
  minute: 9 * 60,
  second: semesterForms(3, "WS 2026/27"),
  width: 361,
  aside: 36,
  greetingSize: 28,
  dateSize: 14,
  secondSize: 12,
  ...over,
});
const names = [undefined, "Anna", "Maria Johanna Katharina", "Friedrich-Wilhelm", "Donaudampfschifffahrtsgesellschaft"];

describe("todayHead", () => {
  it("leaves the search button its place on the first line, for every name, width and text size", () => {
    for (const name of names) {
      for (const width of [288, 361, 408]) {
        for (const scale of [1, 1.35, 1.7]) {
          const input = phone({
            name,
            width,
            greetingSize: 28 * Math.min(scale, 1.5),
            dateSize: 14 * scale,
            secondSize: 12 * scale,
          });
          const head = todayHead(input);
          const [first = "", ...rest] = head.greeting.split("\n");
          const date = textWidth(head.date, "semibold", input.dateSize);
          const second = textWidth(head.second ?? "", "regular", input.secondSize);
          const said = `${name} ${width} ×${scale}: ${JSON.stringify(head)}`;
          expect(head.beside, said).toBe(0);
          expect(displayWidth(first, head.greetingSize), said).toBeLessThanOrEqual(width - input.aside);
          expect(head.oneLine ? date + 12 + second : Math.max(date, second), said).toBeLessThanOrEqual(width);
          for (const line of rest) expect(displayWidth(line, head.greetingSize), said).toBeLessThanOrEqual(width);
        }
      }
    }
  });

  it("keeps the greeting with the name on one line at an ordinary text size, the date and the semester whole under it", () => {
    // Philip's iPhone, 29.12.: a step above the ordinary size, "Philip" stood on a line of its own.
    for (const minute of [60, 9 * 60, 17 * 60, 20 * 60]) {
      const head = todayHead(
        phone({
          name: "Philip",
          minute,
          date: "2026-12-29",
          width: 384,
          greetingSize: 31,
          dateSize: 14.5,
          secondSize: 13.5,
        }),
      );
      expect(head).toMatchObject({ date: "Dienstag, 29. Dezember", second: "3. FS · WS 2026/27", oneLine: true });
      expect(head.greeting).not.toContain("\n");
    }
  });

  it("gives the date and the semester a line each where they don't fit beside each other", () => {
    const large = phone({ date: "2026-09-24", width: 304, dateSize: 30, secondSize: 28 });
    expect(todayHead(large)).toMatchObject({ date: "Do, 24. September", second: "3. FS · WS 2026/27", oneLine: false });
    expect(todayHead(phone({ width: 288 })).oneLine).toBe(true);
  });

  it("shortens the semester before the date", () => {
    const tight = phone({ date: "2026-09-24", width: 304, dateSize: 13, second: semesterForms(12, "WS 2026/27") });
    expect(todayHead(tight)).toMatchObject({ date: "Donnerstag, 24. September", second: "12. FS · WS 26/27" });
  });

  it("keeps the date beside the greeting where the page names the semester elsewhere, as on an iPad", () => {
    const { second: _, ...ipad } = phone({ name: "Philip", width: 780, greetingSize: 34 });
    expect(todayHead(ipad)).toMatchObject({ beside: 1, second: null, date: "Montag, 16. November 2026" });
  });

  it("takes the button's room from the first line only", () => {
    const { second: _, ...wide } = phone({ name: "Maria Johanna Katharina" });
    const without = todayHead({ ...wide, aside: 0 });
    const withButton = todayHead(wide);
    expect(withButton.greeting).toBe("Guten Morgen,\nMaria Johanna Katharina");
    expect(withButton.greeting).toBe(without.greeting);
    expect(withButton.date.length).toBeLessThanOrEqual(without.date.length);
  });
});
