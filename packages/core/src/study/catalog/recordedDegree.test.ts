import { describe, expect, it } from "vitest";
import { matchRecordedDegree, type RecordedSubject } from "./recordedDegree";
import { PICKABLE_PROGRAMMES, type Programme } from "./registry";
import { UNIVERSITY_PROGRAMMES } from "./universityProgrammes";

const row = (
  name: string,
  poYear: number | null,
  mark = "Hauptfach",
  semester: number | null = 3,
): RecordedSubject => ({
  name,
  mark,
  poYear,
  semester,
});
const degree = (heading: string, ...subjects: RecordedSubject[]) => matchRecordedDegree({ heading, subjects });
const BACHELOR = "Bachelor - Erststudium";

/** The programme as the record writes it: its name without the degree, its PO's year. */
function recorded(programme: Programme): RecordedSubject {
  const name = programme.name
    .replace(/^(?:[BM]\.(?:Sc|A|Ed)\.|Nebenfach|Master of)\s+(?:Lehramt Gymnasium, Fach\s+)?/, "")
    .replace(/\s+\((?:Bachelor|M\.A\.)\)$/, "");
  const year = Number(/-po(\d{4})$/.exec(programme.id)?.[1]);
  return row(name, year, programme.degree === "minor" ? "Nebenfach" : "Hauptfach");
}
const shortHeading = (programme: Programme) =>
  programme.degree === "master" || programme.name.startsWith("M.Ed.") ? "Master - Erststudium" : BACHELOR;

describe("the university's record of a degree", () => {
  it("fills the page in for a programme named like its catalog, with its PO and Fachsemester", () => {
    expect(degree(BACHELOR, row("International Economics", 2023))).toEqual({
      subjects: [{ name: "International Economics", match: { kind: "exact", programme: "bsc-ie-po2023" } }],
      prefill: { programme: "bsc-ie-po2023" },
      semester: 3,
    });
  });

  it("never takes any catalog's record for another programme, and names those it can't decide", () => {
    const unsure: string[] = [];
    for (const programme of PICKABLE_PROGRAMMES) {
      const { match } = degree(shortHeading(programme), recorded(programme)).subjects[0]!;
      if (match.kind === "exact") expect(match.programme).toBe(programme.id);
      else {
        expect(match, programme.id).toMatchObject({
          kind: "unsure",
          families: expect.arrayContaining([programme.family]),
        });
        if (programme.degree !== "teaching") unsure.push(programme.id);
      }
      // Lehramt alone is never read out of a heading that doesn't say it.
      if (programme.degree === "teaching") expect(match.kind, programme.id).toBe("unsure");
    }
    expect(unsure.sort()).toEqual([
      "bsc-biologie-po2024",
      "bsc-chemie-po2025",
      "bsc-geographie-po2021",
      "bsc-psychologie-po2021",
      "bsc-psychologie-po2026",
      "hf-philosophie-po2026",
      "hf-politikwissenschaft-po2018",
      "hf-politikwissenschaft-po2024",
      "msc-physik-po2025",
    ]);
  });

  it("finds every Lehramt subject once the heading says Lehramt, and none of its namesakes", () => {
    for (const programme of PICKABLE_PROGRAMMES.filter((one) => one.degree === "teaching")) {
      const heading = programme.name.startsWith("M.Ed.") ? "Master of Education" : "Bachelor of Education";
      const { match } = degree(heading, recorded(programme)).subjects[0]!;
      expect(match).toEqual({ kind: "exact", programme: programme.id });
    }
  });

  it("doesn't take a programme the app lacks for the Lehramt subject of the same name", () => {
    expect(UNIVERSITY_PROGRAMMES.find((one) => one.name === "B.Sc. Mathematik")?.inApp).toBeNull();
    const maths = degree(BACHELOR, row("Mathematik", 2026));
    expect(maths.subjects[0]?.match).toEqual({ kind: "unsure", families: ["bed-mathematik"] });
    expect(maths.prefill).toBeNull();
    expect(degree("Bachelor of Science", row("Mathematik", 2026)).subjects[0]?.match).toEqual({ kind: "none" });
  });

  it("puts two Lehramt subjects together, whatever tells that it is Lehramt", () => {
    const parts = ["bed-mathematik-po2026", "bed-physik-po2025", "bed-bildungswissenschaften-po2015"];
    const subjects = [row("Mathematik", 2026), row("Physik", 2025)];
    for (const one of [
      degree("Bachelor of Education", ...subjects),
      degree(BACHELOR, ...subjects),
      degree(BACHELOR, ...subjects, row("Bildungswissenschaften", 2015, "")),
    ]) {
      expect(one.prefill).toEqual({ programme: "bed-mathematik-po2026", parts });
      expect(one.subjects).toHaveLength(2);
    }
  });

  it("puts a Hauptfach and its Nebenfach together in either order, and tells them from Lehramt", () => {
    const main = row("Politikwissenschaft", 2024);
    const minor = row("Soziologie", 2023, "Nebenfach", 1);
    const expected = {
      prefill: {
        programme: "hf-politikwissenschaft-po2024",
        parts: ["hf-politikwissenschaft-po2024", "nf-soziologie-po2023"],
      },
      semester: 3,
    };
    expect(degree(BACHELOR, main, minor)).toMatchObject(expected);
    expect(degree(BACHELOR, minor, main)).toMatchObject(expected);
  });

  it("keeps the programme where the PO is missing or not in the app, and asks for the PO", () => {
    for (const year of [null, 2009]) {
      const one = degree(BACHELOR, row("Informatik", year));
      expect(one.subjects[0]?.match).toEqual({ kind: "po", family: "bsc-informatik" });
      expect(one.prefill).toBeNull();
    }
  });

  it("leaves the choice to the student where the record is unknown, unclear or only half in the app", () => {
    const open: [string, ReturnType<typeof degree>][] = [
      ["a programme the app lacks", degree(BACHELOR, row("Japanologie", 2021))],
      ["a degree of no known level", degree("Staatsexamen", row("Informatik", 2021))],
      ["no heading", degree("", row("Informatik", 2021))],
      ["both Psychologie programmes", degree(BACHELOR, row("Psychologie", 2021))],
      ["a word for the subject the app doesn't know", degree(BACHELOR, row("Soziologie", 2023, "Beifach"))],
      ["a Nebenfach the app lacks", degree(BACHELOR, row("Soziologie", 2023), row("Japanologie", 2021, "Nebenfach"))],
      ["a Nebenfach without its Hauptfach", degree(BACHELOR, row("Soziologie", 2023, "Nebenfach"))],
      ["a Hauptfach with itself", degree(BACHELOR, row("Soziologie", 2023), row("Soziologie", 2023, "Nebenfach"))],
      ["a third subject", degree(BACHELOR, row("Mathematik", 2026), row("Physik", 2025), row("Deutsch", 2022))],
      ["Lehramt at vocational schools", degree("Bachelor Lehramt an Beruflichen Schulen", row("Deutsch", 2022))],
      ["no subject", degree(BACHELOR)],
    ];
    for (const [label, one] of open) expect(one.prefill, label).toBeNull();
  });

  it("reads names across case, dashes, translations and the other half of a double name", () => {
    const exact = (name: string, year: number, heading = BACHELOR) =>
      degree(heading, row(name, year)).prefill?.programme;
    expect(exact("Computational Linguistics", 2014)).toBe("ba-computerlinguistik-po2014");
    expect(exact("PSYCHOLOGIE - POLYVALENT", 2021)).toBe("bsc-psychologie-polyvalent-po2021");
    expect(exact("Cellular and Immunological Biosciences", 2024, "Master")).toBe(
      "msc-cellular-and-immunological-biosciences-po2024",
    );
  });
});
