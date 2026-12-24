import { describe, expect, it, vi } from "vitest";

vi.mock("../../ui", () => ({ SPACE: { s: 8 } }));

const { restForTyping } = await import("./restForTyping");

/** "Über dich" at the default text size: the heading ends at 56, two labelled fields under it. */
const ABOUT = { heading: 56, content: 252 };
const VORNAME = { top: 94, bottom: 138 };
const ZIELNOTE = { top: 176, bottom: 220 };

/** The heading is whole or gone, and the field with its label, which grows by `scale`, stands in the page. */
function check(page: { view: number; content: number; heading: number }, field: typeof VORNAME, scale = 1) {
  const { y, room } = restForTyping(page, field, scale);
  expect(y === 0 || y >= page.heading, `the heading is cut at ${y}`).toBe(true);
  // A thousandth of a point for what adding fractions loses.
  expect(y).toBeLessThanOrEqual(Math.max(0, page.content + room - page.view) + 0.001);
  expect(field.top - 22 * scale).toBeGreaterThanOrEqual(y);
  if (page.view >= field.bottom - field.top + 22 * scale + 16) expect(field.bottom).toBeLessThanOrEqual(y + page.view);
  return { y, room };
}

describe("restForTyping", () => {
  it("leaves a heading it can't scroll past whole when the field fits under it", () => {
    expect(check({ ...ABOUT, view: 228 }, VORNAME)).toEqual({ y: 0, room: 0 });
  });

  it("scrolls the heading away whole where the field doesn't fit under it, with room under the step if it needs it", () => {
    expect(check({ ...ABOUT, view: 200 }, ZIELNOTE)).toEqual({ y: 146, room: 94 });
  });

  it("brings a search field to the top, so its hits stay above the keyboard", () => {
    const page = { view: 300, content: 900, heading: 56 };
    expect(restForTyping(page, { top: 72, bottom: 116 }, 1)).toEqual({ y: 56, room: 0 });
  });

  it("rests at the end of a page that ends before the field reaches the top, once the heading is gone", () => {
    expect(check({ view: 300, content: 420, heading: 56 }, { top: 300, bottom: 344 })).toEqual({ y: 120, room: 0 });
  });

  it("never cuts the heading or the field, at any height a phone's keyboard leaves and up to the largest text", () => {
    for (let scale = 1; scale <= 3; scale += 0.25)
      for (let view = 90; view <= 500; view += 5) {
        const page = { view, content: ABOUT.content * scale, heading: ABOUT.heading * scale };
        for (const field of [VORNAME, ZIELNOTE])
          // A label stops growing at 1.6 times its size, a field at twice.
          check(
            page,
            { top: field.top * scale, bottom: field.top * scale + 44 * Math.min(2, scale) },
            Math.min(1.6, scale),
          );
      }
  });
});
