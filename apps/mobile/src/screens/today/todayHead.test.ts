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
          const date = Math.max(
            textWidth(head.date, "semibold", input.dateSize),
            textWidth(head.second ?? "", "regular", input.secondSize),
          );
          const said = `${name} ${width} ×${scale}: ${JSON.stringify(head)}`;
          expect(displayWidth(first, head.greetingSize) + (head.beside ? 12 + date : 0), said).toBeLessThanOrEqual(
            width - input.aside,
          );
          for (const line of rest) expect(displayWidth(line, head.greetingSize), said).toBeLessThanOrEqual(width);
        }
      }
    }
  });

  it("takes the button's room from the first line only", () => {
    const without = todayHead(phone({ name: "Maria Johanna Katharina", aside: 0 }));
    const withButton = todayHead(phone({ name: "Maria Johanna Katharina" }));
    expect(withButton.greeting).toBe("Guten Morgen,\nMaria Johanna Katharina");
    expect(withButton.greeting).toBe(without.greeting);
    expect(withButton.date.length).toBeLessThanOrEqual(without.date.length);
  });
});
