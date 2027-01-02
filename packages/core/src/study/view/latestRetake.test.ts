import { describe, expect, it } from "vitest";
import { catalogOf } from "../catalog/degree";
import { bundledCatalog } from "../catalog/registry";
import type { SemesterName } from "../semester/semesterName";
import { studyData } from "../testFixtures";
import { latestRetake } from "./latestRetake";

/** Studying since WS 2026/27, so SS 2027 is the 2nd study semester, WS 2027/28 the 3rd and SS 2028 the 4th. */
const by = (id: string, code: string, failedIn: SemesterName, leaveSemesters: SemesterName[] = []) => {
  const catalog = bundledCatalog(id);
  const profile = { track: catalog.undecidedTrack, studyStart: "WS 2026/27" as const, leaveSemesters };
  return latestRetake({ ...studyData({ catalog }), profile }, code, failedIn, "2027-02-20");
};

describe("the latest semester of a retake", () => {
  it("is the next one where the ordinance gives the Orientierungsprüfung's exams that (AT Politikwissenschaft 2019 § 9 S. 2)", () => {
    expect(by("hf-politikwissenschaft-po2019", "POL-M2", "WS 2026/27")).toBe("SS 2027");
    expect(by("hf-politikwissenschaft-po2019", "POL-M2", "SS 2027")).toBe("WS 2027/28");
  });

  it("is never after the semester the Orientierungsprüfung has to be passed in (AT Neuphilologie 2017 § 9 S. 3, § 27 Abs. 2)", () => {
    const asw = (failedIn: SemesterName) => by("hf-allgemeine-sprachwissenschaft-po2013", "ASW-BA-01", failedIn);
    expect(asw("WS 2026/27")).toBe("WS 2027/28");
    expect(asw("SS 2027")).toBe("WS 2027/28");
    // Failed in the 3rd itself: only the Nachholtermin of the same semester is left, then nothing.
    expect(asw("WS 2027/28")).toBe("WS 2027/28");
    expect(asw("SS 2028")).toBeNull();
  });

  it("keeps to a module deadline under a Rahmenordnung as well (KRPO § 26 Abs. 2, § 32 S. 2)", () => {
    expect(by("hf-english-and-american-studies-po2022", "EAS_BA_01", "WS 2026/27")).toBe("WS 2027/28");
    expect(by("hf-english-and-american-studies-po2022", "EAS_BA_01", "SS 2027")).toBe("WS 2027/28");
    expect(by("hf-english-and-american-studies-po2022", "EAS_BA_03", "SS 2027")).toBe("SS 2028");
  });

  it("moves with a leave semester, which is no study semester", () => {
    const leave = ["WS 2027/28"] as SemesterName[];
    expect(by("hf-allgemeine-sprachwissenschaft-po2013", "ASW-BA-01", "SS 2027", leave)).toBe("SS 2028");
  });

  it("is never a leave semester, which would read as a last chance the student can't take (ZIO § 14 Abs. 4)", () => {
    const leave = ["SS 2027"] as SemesterName[];
    expect(by("hf-politikwissenschaft-po2019", "POL-M2", "WS 2026/27", leave)).toBeNull();
    // The semester after next, under an older general part, a Rahmenordnung, and for a module without a deadline.
    const later = ["WS 2027/28"] as SemesterName[];
    expect(by("hf-allgemeine-sprachwissenschaft-po2013", "ASW-BA-01", "WS 2026/27", later)).toBeNull();
    expect(by("hf-english-and-american-studies-po2022", "EAS_BA_01", "WS 2026/27", later)).toBeNull();
    expect(by("hf-politikwissenschaft-po2019", "POL-M6", "WS 2026/27", later)).toBeNull();
  });

  it("stays where it is with leave between the failed exam and it", () => {
    const leave = ["SS 2027"] as SemesterName[];
    expect(by("hf-allgemeine-sprachwissenschaft-po2013", "ASW-BA-01", "WS 2026/27", leave)).toBe("WS 2027/28");
    expect(by("hf-politikwissenschaft-po2019", "POL-M6", "WS 2026/27", leave)).toBe("WS 2027/28");
  });

  it("leaves a module alone that others can stand in for (two of four in the B.Sc. Informatik)", () => {
    expect(by("bsc-informatik-po2021", "INFM1110", "SS 2027")).toBe("SS 2028");
  });

  it("is none where the app can't tell which rule holds", () => {
    expect(by("nf-geschichtswissenschaft-po2012", "Gesch_BA_GM_2", "WS 2026/27")).toBeNull();
  });

  it("is only one both rules allow where the ordinance doesn't say which is the module's (Germanistik 2012)", () => {
    // Two of three count: for them the 3rd study semester is the end, for the other one the 2nd semester after the exam.
    expect(by("hf-germanistik-po2012", "GERHF-GER-BA-01", "WS 2026/27")).toBe("WS 2027/28");
    expect(by("nf-germanistik-po2012", "GERNF-GER-BA-03", "WS 2026/27")).toBe("WS 2027/28");
    expect(by("hf-germanistik-po2012", "GERHF-GER-BA-01", "SS 2027")).toBeNull();
  });

  it("keeps each part's own deadline in a degree made of parts", () => {
    const parts = ["hf-politikwissenschaft-po2019", "nf-english-and-american-studies-po2022"];
    const catalog = catalogOf({ programme: parts[0]!, parts });
    const profile = { track: catalog.undecidedTrack, studyStart: "WS 2026/27" as const, leaveSemesters: [] };
    const latest = (code: string) =>
      latestRetake({ ...studyData({ catalog }), profile }, code, "WS 2026/27", "2027-02-20");
    expect(latest("POL-M2")).toBe("SS 2027");
    expect(latest("EAS_BA_01")).toBe("WS 2027/28");
  });
});
