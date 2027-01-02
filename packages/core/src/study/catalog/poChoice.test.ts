import { describe, expect, it } from "vitest";
import type { IsoDate } from "../../time/isoDate";
import type { SemesterName } from "../semester/semesterName";
import { defaultPo, familyOf, poChoices, poForStart, poOfFamily, programmeFamilies } from "./poChoice";
import { PICKABLE_PROGRAMMES, type Programme } from "./registry";

// An invented programme with a new PO from WS 2026/27 and an old one its students may stay under until 30.09.2028.
const po = (id: string, name: string, from: SemesterName | null, until: IsoDate | null): Programme => ({
  id,
  name: "B.Sc. Testwissenschaft",
  degree: "bachelor",
  department: "test",
  faculty: "mathnat",
  family: "bsc-test",
  po: { name, from, until, sources: [] },
});
const OLD = po("bsc-test-po2021", "PO 2021", "WS 2021/22", "2028-09-30");
const NEW = po("bsc-test-po2026", "PO 2026", "WS 2026/27", null);
const [family] = programmeFamilies([OLD, NEW]);
const TODAY = "2026-12-12";
const ids = (programmes: readonly Programme[]) => programmes.map((programme) => programme.id);

describe("programmeFamilies", () => {
  it("lists a programme once, its POs newest first", () => {
    expect(family?.pos.map((p) => p.po.name)).toEqual(["PO 2026", "PO 2021"]);
    // The picker's: every catalog but the Bildungswissenschaften, which a Lehramt degree fills by itself.
    expect(programmeFamilies().length).toBe(new Set(PICKABLE_PROGRAMMES.map((p) => p.family)).size);
    expect(programmeFamilies().some((f) => f.pos.some((p) => p.part?.role === "education"))).toBe(false);
    expect(
      programmeFamilies()
        .find((f) => f.pos.some((p) => p.id === "bsc-physik-po2013"))
        ?.pos.map((p) => p.id),
    ).toEqual(["bsc-physik-po2022", "bsc-physik-po2013"]);
  });
});

describe("poChoices and defaultPo", () => {
  if (!family) throw new Error("no family");

  it("put a student who starts under the new PO under it, without a choice", () => {
    expect(ids(poChoices(family, "WS 2026/27", TODAY))).toEqual(["bsc-test-po2026"]);
    expect(defaultPo(family, "SS 2027", TODAY)).toBe("bsc-test-po2026");
  });

  it("keep an earlier start on the old PO by default, and let them say they switched to the new one", () => {
    expect(ids(poChoices(family, "WS 2024/25", TODAY))).toEqual(["bsc-test-po2026", "bsc-test-po2021"]);
    expect(defaultPo(family, "WS 2024/25", TODAY)).toBe("bsc-test-po2021");
  });

  it("put an earlier start under the new PO where the old one is only for those who applied to stay, and keep it to choose", () => {
    const [applied] = programmeFamilies([{ ...OLD, po: { ...OLD.po, onApplicationBy: "2026-11-30" } }, NEW]);
    if (!applied) throw new Error("no family");
    expect(defaultPo(applied, "WS 2024/25", TODAY)).toBe("bsc-test-po2026");
    expect(ids(poChoices(applied, "WS 2024/25", TODAY))).toEqual(["bsc-test-po2026", "bsc-test-po2021"]);
    expect(poForStart("bsc-test-po2021", "WS 2024/25", "SS 2025", TODAY, [applied])).toBe("bsc-test-po2021");
  });

  it("move everyone to the new PO once the old one's deadline has passed", () => {
    expect(ids(poChoices(family, "WS 2024/25", "2028-10-01"))).toEqual(["bsc-test-po2026"]);
    expect(defaultPo(family, "WS 2024/25", "2028-09-30")).toBe("bsc-test-po2021");
    expect(defaultPo(family, "WS 2024/25", "2028-10-01")).toBe("bsc-test-po2026");
  });

  it("take the newest without a study start, and the oldest running one for a start before every PO the app has", () => {
    expect(defaultPo(family, null, TODAY)).toBe("bsc-test-po2026");
    expect(defaultPo(family, "WS 2019/20", TODAY)).toBe("bsc-test-po2021");
  });

  it("keep a PO the student switched to while a new start still allows it", () => {
    // Switched to the new PO (the start's own is the old one), then corrected the start within the old PO's years.
    expect(poForStart("bsc-test-po2026", "WS 2024/25", "WS 2023/24", TODAY, [family])).toBe("bsc-test-po2026");
    // On the old PO, then the start moved into the new PO's years: the old one no longer fits.
    expect(poForStart("bsc-test-po2021", "WS 2024/25", "WS 2027/28", TODAY, [family])).toBe("bsc-test-po2026");
  });

  it("let a PO the start put the student under follow the start, both ways", () => {
    // The new PO only because of a later start: an earlier start is under the old one.
    expect(poForStart("bsc-test-po2026", "WS 2027/28", "WS 2024/25", TODAY, [family])).toBe("bsc-test-po2021");
    expect(poForStart("bsc-test-po2021", "WS 2022/23", "WS 2024/25", TODAY, [family])).toBe("bsc-test-po2021");
    // Checked against its own start (the first start's last word): a PO the start doesn't allow gives way to its own.
    expect(poForStart("bsc-test-po2021", "WS 2027/28", "WS 2027/28", TODAY, [family])).toBe("bsc-test-po2026");
    expect(poForStart("bsc-test-po2026", "WS 2024/25", "WS 2024/25", TODAY, [family])).toBe("bsc-test-po2026");
  });

  it("move the newest PO, the default without a study start, to the PO of the first start set later", () => {
    expect(poForStart("bsc-test-po2026", null, "WS 2024/25", TODAY, [family])).toBe("bsc-test-po2021");
    expect(poForStart("bsc-test-po2026", null, "WS 2026/27", TODAY, [family])).toBe("bsc-test-po2026");
    // The old PO without a start was the student's choice, and the start still allows it.
    expect(poForStart("bsc-test-po2021", null, "WS 2024/25", TODAY, [family])).toBe("bsc-test-po2021");
  });

  it("never offer or default to a future PO before its first semester, unless the student picked a future start under it", () => {
    const beforeNew = "2026-06-15"; // SS 2026, before NEW's WS 2026/27
    expect(ids(poChoices(family, "WS 2024/25", beforeNew))).toEqual(["bsc-test-po2021"]);
    expect(defaultPo(family, "WS 2024/25", beforeNew)).toBe("bsc-test-po2021");
    expect(ids(poChoices(family, null, beforeNew))).toEqual(["bsc-test-po2021"]);
    expect(defaultPo(family, null, beforeNew)).toBe("bsc-test-po2021");
    // A student who explicitly picks a future study start under the upcoming PO still gets it.
    expect(ids(poChoices(family, "WS 2026/27", beforeNew))).toEqual(["bsc-test-po2026"]);
    expect(defaultPo(family, "WS 2026/27", beforeNew)).toBe("bsc-test-po2026");
  });

  it("keep an old PO past its deadline while the start is still its own or earlier than its first semester, until the student chooses", () => {
    const after = "2028-10-01";
    expect(poForStart("bsc-test-po2021", "WS 2022/23", "WS 2023/24", after, [family])).toBe("bsc-test-po2021");
    expect(poForStart("bsc-test-po2021", "WS 2021/22", "WS 2019/20", after, [family])).toBe("bsc-test-po2021");
    expect(poForStart("bsc-test-po2021", "WS 2022/23", "WS 2026/27", after, [family])).toBe("bsc-test-po2026");
    expect(poForStart("hf-allgemeine-rhetorik-po2019", "WS 2019/20", "WS 2018/19", after)).toBe(
      "hf-allgemeine-rhetorik-po2019",
    );
  });

  it("keep a programme with one PO, and an id the app doesn't have, whatever the start", () => {
    expect(poForStart("ecoba-po2023", "WS 2024/25", "WS 2019/20", TODAY)).toBe("ecoba-po2023");
    expect(poForStart("bsc-unknown-po2030", "WS 2024/25", "WS 2019/20", TODAY)).toBe("bsc-unknown-po2030");
  });

  it("keep the student's PO when they pick its programme again, else take the start's", () => {
    expect(poOfFamily(family, "bsc-test-po2026", "WS 2022/23", TODAY)).toBe("bsc-test-po2026");
    expect(poOfFamily(family, "ecoba-po2023", "WS 2022/23", TODAY)).toBe("bsc-test-po2021");
  });

  it("find the family of a programme id, and none for an id the app doesn't have", () => {
    expect(familyOf("bsc-test-po2021", [family])?.family).toBe("bsc-test");
    expect(familyOf("ecoba-po2023")?.pos.map((p) => p.id)).toEqual(["ecoba-po2023"]);
    expect(familyOf("bsc-unknown-po2030")).toBeUndefined();
  });
});
