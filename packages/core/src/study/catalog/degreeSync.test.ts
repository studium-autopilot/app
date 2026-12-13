/**
 * A degree made of parts between two devices, one with an app from before parts (docs/sync.md › Merge): whatever the older app
 * writes, the merged profile reads as what it meant, and never as a programme with another programme's parts.
 */
import { describe, expect, it } from "vitest";
import { writeFields } from "../../sync/fields";
import { mergeRows, rowId, type SyncRow } from "../../sync/rows";
import { catalogOf, degreeOf } from "./degree";

const BED = "bed-wiwi-po2015";
const degree = { programme: BED, track: "withThesis", parts: [BED] };
/** The degree's composed catalog: its id grows with the parts bundled later (the Bildungswissenschaften fill their slot). */
const COMPOSED = catalogOf(degree).id;

const write = (held: SyncRow | null, fields: Record<string, unknown>, t: number, device: string) => writeFields(held, "profile", "profile", fields, { t, device });
const whole = (value: Record<string, unknown>, t: number, device: string): SyncRow => ({ kind: "profile", key: "profile", value: JSON.stringify(value), t, device, deleted: false });
const merged = (...rows: SyncRow[]) => JSON.parse(mergeRows(rows).get(rowId(rows[0] as SyncRow))?.value ?? "{}") as { programme?: string; parts?: string[]; track?: string };

describe("a degree made of parts and an older app on another device", () => {
  const newer = write(null, degree, 1_000, "dNew");

  it("reads the newer app's degree as composed", () => {
    expect(COMPOSED.startsWith("bed2015:bed-wiwi-po2015")).toBe(true);
    expect(catalogOf(merged(newer)).id).toBe(COMPOSED);
  });

  it("reads an older app's later choice of another programme, written by field, as that programme alone", () => {
    const older = write(newer, { programme: "ecoba-po2023", track: "open" }, 2_000, "dOld");
    const profile = merged(newer, older);
    expect(profile.parts).toEqual([BED]);
    expect(degreeOf(profile)).toBeNull();
    expect(catalogOf(profile).id).toBe("ecoba-po2023");
  });

  it("drops the parts with an older app's whole-row write", () => {
    const older = whole({ programme: BED, track: "withThesis", studyStart: "WS 2026/27", leaveSemesters: [] }, 2_000, "dOld");
    const profile = merged(newer, older);
    expect(profile.parts).toBeUndefined();
    expect(catalogOf(profile).id).toBe(BED);
  });

  it("keeps the degree where the older app only chose the thesis track of the same programme", () => {
    const older = write(newer, { programme: BED, track: "withoutThesis" }, 2_000, "dOld");
    const profile = merged(newer, older);
    expect(catalogOf(profile).id).toBe(COMPOSED);
    expect(catalogOf(profile).tracks.some((t) => t.id === profile.track)).toBe(true);
  });

  it("lets the newer app's later degree win over an older write", () => {
    const older = write(null, { programme: "ecoba-po2023", track: "open" }, 1_000, "dOld");
    const later = write(older, degree, 2_000, "dNew");
    expect(catalogOf(merged(older, later)).id).toBe(COMPOSED);
  });
});
