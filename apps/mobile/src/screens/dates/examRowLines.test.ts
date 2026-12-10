import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("an exam's row", () => {
  it("never caps its meta's lines, so a long one wraps in full rather than ending in …", () => {
    // Review U8-V1 (06.12.2026): `metaLines={4}` cut S100's row at twice the text size after "in 9 Tagen ·": its time and
    // "abmelden bis Fr 05.02." could not be read, on Heute and Prüfungen. `DenseRow` never cuts by default.
    const source = readFileSync(new URL("./ExamRow.tsx", import.meta.url), "utf8");
    expect(source).toMatch(/<DenseRow\b/);
    expect(source).not.toMatch(/\bmetaLines\s*=|numberOfLines|ellipsizeMode/);
  });
});
