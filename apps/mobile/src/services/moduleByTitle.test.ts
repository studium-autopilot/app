import { bundledCatalog } from "@studium-autopilot/core";
import { expect, it } from "vitest";
import { moduleByTitle } from "./moduleByTitle";

it("finds Pharmazie's modules by the names and numbers its courses have in Alma", () => {
  const moduleOf = moduleByTitle(bundledCatalog("stex-pharmazie-po2008"));
  const practical = "Allgemeine und analytische Chemie der anorganischen Arznei-, Hilfs- und Schadstoffe";
  const courses: readonly (readonly [string, string | null])[] = [
    ["Chemie für Pharmazeut*innen", "PHARM-1.1"],
    [`Seminar zum Praktikum ${practical} (unter Einbeziehung von Arzneibuchmethoden)`, "PHARM-1.1"],
    ["Übungen zum Praktikum Qualitative und Quantitative Bestimmung von Arznei-, Hilfs- und Schadstoffen", "PHARM-2.1"],
    ['Seminar zum Praktikum "Chemie der organischen Arznei-, Hilfs- und Schadstoffe"', "PHARM-3.1"],
    ["Übungen zur Instrumentellen Analytik", "PHARM-3.2"],
    ["Einführung in die instrumentelle Analytik / Elektrochemie", "PHARM-3.2"],
    ["Physikalisch-chemisches Laborpraktikum für Studierende der Pharmazie", "PHARM-2.4"],
    ["Seminar zum Praktikum Pharmazeutische Biologie I & II", "PHARM-4.2"],
    ["Grundlagen der Arzneiformenlehre", "PHARM-4.3"],
    ["Pharmazeutische Biologie III (Biologische und phytochemische Untersuchungen)", "PHARM-G1"],
    ["Seminar zum Praktikum Pharmazeutische Technologie - Arzneiformen", "PHARM-F1"],
    ["Klinische Pharmazie", "PHARM-I2"],
    ["PHA-PMC0810 Seminar", "PHARM-H2"],
    // Without a proof of their own, the Hauptvorlesungen keep their own names.
    ["Pharmazeutische Biologie", null],
    ["Pharmazeutische Technologie", null],
    ["Pharmazeutische / Medizinische Chemie", null],
    ["Spezielle Rechtsgebiete", null],
  ];
  for (const [title, code] of courses) expect(moduleOf(title), title).toBe(code);
});
