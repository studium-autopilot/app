import { describe, expect, it } from "vitest";
import { axisLabels } from "./seasonAxis";

const months = ["Nov", "Dez", "Jan", "Feb", "Mär", "Apr"].map((name, i) => ({ name, at: i * 0.18 }));
const sizes = { month: () => 26, today: 40, inset: 4, gap: 4 };
const names = (axis: { months: { month: { name: string } }[] }) => axis.months.map(({ month }) => month.name);

describe("the season card's axis", () => {
  it('never leaves out a month for "heute": on a phone it stands under them ("Dez", where the registration opens, was gone)', () => {
    // 16 November on a phone's card: "heute" has no place between "Nov" and "Dez".
    const axis = axisLabels(months, 0.09, 350, sizes);
    expect(names(axis)).toEqual(["Nov", "Dez", "Jan", "Feb", "Mär", "Apr"]);
    expect(axis.todayRow).toBe(1);
    expect(axis.todayLeft).toBeCloseTo(0.09 * 350 - 20);
  });

  it('keeps "heute" beside the months where one of its places is free', () => {
    const axis = axisLabels(months, 0.09, 960, sizes);
    expect(axis).toMatchObject({ todayRow: 0, todayLeft: 0.09 * 960 + 4 });
    expect(names(axis)).toHaveLength(6);
  });

  it("stands at the card's edges without leaving it", () => {
    for (const today of [0, 1]) {
      const { todayLeft } = axisLabels(months, today, 350, sizes);
      expect(todayLeft).toBeGreaterThanOrEqual(0);
      expect(todayLeft).toBeLessThanOrEqual(310);
    }
  });
});
