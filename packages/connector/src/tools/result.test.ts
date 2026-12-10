import { describe, expect, it } from "vitest";
import { fitList, utf8Length } from "./result";

describe("results under the byte cap", () => {
  it("counts UTF-8 bytes, not characters", () => {
    expect(utf8Length("Prüfung")).toBe(8);
    expect(utf8Length("Hörsaal – 21 😀")).toBe(new TextEncoder().encode("Hörsaal – 21 😀").length);
  });

  it("cuts a long list by whole entries, says so and names the call for the rest", () => {
    const rows = Array.from({ length: 200 }, (_, i) => ({ date: `2026-12-${String((i % 28) + 1).padStart(2, "0")}`, title: `Übung ${i} – Raumänderung` }));
    const value = { as_of: { uploaded: "x" }, rows };
    const cut = fitList<{ date: string }>(value, "rows", (left) => `Call dates with from=${left.date} for the rest.`, 2_000);
    const kept = cut.rows as unknown[];
    expect(utf8Length(JSON.stringify(cut))).toBeLessThanOrEqual(2_000);
    expect(kept.length).toBeGreaterThan(10);
    expect(kept).toEqual(rows.slice(0, kept.length));
    expect(cut).toMatchObject({ truncated: true, next: `Call dates with from=${rows[kept.length]?.date} for the rest.` });
    expect(utf8Length(JSON.stringify({ ...cut, rows: rows.slice(0, kept.length + 1) }))).toBeGreaterThan(2_000);
  });

  it("leaves a list that fits alone", () => {
    const value = { rows: [{ title: "kurz" }] };
    expect(fitList(value, "rows", () => "never")).toBe(value);
  });
});
