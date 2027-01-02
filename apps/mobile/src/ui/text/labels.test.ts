import { bundledCatalog, type ProgrammeCatalog, type TrackRules } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { milestoneLabel, orientationLine } from "./labels";

describe("orientationLine", () => {
  it("says an Orientierungsprüfung's state as OP, module deadlines' as Frist", () => {
    expect(orientationLine({ kind: "orientationExam", met: false, ects: 12, required: 24 })).toBe("OP 12 / 24");
    expect(orientationLine({ kind: "orientationExam", met: false, ects: 12.5, required: 24 })).toBe("OP 12,5 / 24");
    expect(orientationLine({ kind: "orientationExam", met: true, ects: 24, required: 24 })).toBe("OP bestanden");
    expect(orientationLine({ kind: "moduleDeadline", met: false, ects: 6, required: 18 })).toBe("Frist 6 / 18");
    expect(orientationLine({ kind: "moduleDeadline", met: true, ects: 18, required: 18 })).toBe("Frist erfüllt");
  });
});

describe("milestoneLabel", () => {
  const ecoba = bundledCatalog("ecoba-po2023");
  const withOrientation = (orientation: TrackRules["orientation"]): ProgrammeCatalog => {
    const { orientation: _rule, ...rules } = ecoba.rules.economics as TrackRules;
    return { ...ecoba, rules: { ...ecoba.rules, economics: { ...rules, ...(orientation ? { orientation } : {}) } } };
  };

  it("never calls module deadlines an Orientierungsprüfung", () => {
    expect(milestoneLabel(ecoba, "economics", "orientation")).toBe("Orientierungsprüfung");
    const deadlines = withOrientation({
      kind: "moduleDeadline",
      modules: ["B110"],
      requiredEcts: 6,
      deadlineStudySemester: 3,
    });
    expect(milestoneLabel(deadlines, "economics", "orientation")).toBe("Fristmodule");
  });

  it("names the milestone where the track has no rule of its own", () => {
    expect(milestoneLabel(withOrientation(undefined), "economics", "orientation")).toBe("Orientierungsprüfung");
  });

  it("names the thesis itself where its block holds other modules too", () => {
    const sport = bundledCatalog("bsc-sportwissenschaft-sportmanagement-po2026");
    expect(milestoneLabel(sport, "standard", "thesis")).toBe("Bachelorarbeit");
    expect(milestoneLabel(bundledCatalog("bsc-geographie-po2021"), "standard", "thesis")).toBe(
      "Abschlussmodul: Bachelorarbeit",
    );
  });
});
