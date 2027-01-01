import { describe, expect, it } from "vitest";
import { displayWidth, textWidth } from "../../ui/text";
import { dateIn, greetingIn, type GreetingInput } from "./todayHead";

/** An iPhone's card less the words' inset, and the magnifier's place. */
const phone = (over: Partial<GreetingInput> = {}): GreetingInput => ({
  minute: 9 * 60,
  width: 329,
  aside: 32,
  size: 28,
  ...over,
});
const names = [undefined, "Anna", "Maria Johanna Katharina", "Friedrich-Wilhelm", "Donaudampfschifffahrtsgesellschaft"];

describe("greetingIn", () => {
  it("leaves the search button its place on the first line, for every name, width and text size", () => {
    for (const name of names)
      for (const width of [256, 329, 376, 860])
        for (const scale of [1, 1.35, 1.5]) {
          const input = phone({ name, width, size: 28 * scale });
          const { lines, size } = greetingIn(input);
          const said = `${name} ${width} ×${scale}: ${lines.join("/")} at ${size}`;
          lines.forEach((line, i) =>
            expect(displayWidth(line, size), said).toBeLessThanOrEqual(i === 0 ? width - input.aside : width),
          );
        }
  });

  it("keeps a size above nothing where there is no room at all", () => {
    for (const width of [0, 1, 32]) expect(greetingIn(phone({ name: "Anna", width })).size).toBeGreaterThan(0);
  });

  it("keeps the greeting with the name on one line at an ordinary text size, at any hour", () => {
    for (const minute of [60, 9 * 60, 17 * 60, 20 * 60])
      for (const name of ["", "Anna", "Philip"]) {
        const { lines } = greetingIn(phone({ name, minute }));
        expect(lines).toHaveLength(1);
        expect(lines[0]).toContain(name);
      }
  });

  it("puts a long name under the greeting's words, and breaks it only between words or after its hyphen", () => {
    const lines = (name: string, width: number) => greetingIn(phone({ name, width })).lines;
    expect(lines("Maria Johanna Katharina", 329)).toEqual(["Guten Morgen,", "Maria Johanna Katharina"]);
    expect(lines("Maria Johanna Katharina", 250)).toEqual(["Guten Morgen,", "Maria Johanna", "Katharina"]);
    expect(lines("Friedrich-Wilhelm", 200)).toEqual(["Guten Morgen,", "Friedrich-", "Wilhelm"]);
  });
});

describe("dateIn", () => {
  it("says the day as long as it fits", () => {
    expect(dateIn("2026-12-16", 329, 13)).toBe("Mittwoch, 16. Dezember");
    expect(dateIn("2026-12-16", 120, 13)).toBe("Mi, 16. Dezember");
    expect(dateIn("2026-12-16", 40, 13)).toBe("Mi, 16.12.");
    const long = dateIn("2026-09-24", 200, 30);
    expect(textWidth(long, "semibold", 30)).toBeLessThanOrEqual(200);
  });
});
