import {
  catalogOf,
  headedDegree,
  partOptions,
  partSlot,
  PROGRAMMES,
  withPart,
  type StudyProfile,
} from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import {
  blockLines,
  blockScale,
  choosesThesisLater,
  draftPlan,
  namesFit,
  planOf as planOrNone,
  semesterLabel,
  semesterLine,
  stretches,
} from "./planModel";

const study = (programme: string, parts?: StudyProfile["parts"]) => {
  const profile = { programme, ...(parts ? { parts } : {}) } as StudyProfile;
  return { profile, catalog: catalogOf(profile) };
};
const planOf = (...of: Parameters<typeof planOrNone>) => planOrNone(...of) ?? [];
const ecoba = study("ecoba-po2023");
const shape = (track: string, now: number | null) =>
  stretches(planOf(ecoba, track), now).map((stretch) => stretch.map((semester) => semester.n));

describe("the plan on the first start's stage", () => {
  it("leaves open what depends on the Variante, as one stretch, until it is chosen", () => {
    expect(shape("open", null)).toEqual([[1], [2], [3, 4, 5], [6]]);
    expect(shape("economics", null)).toEqual([[1], [2], [3], [4], [5], [6]]);
  });

  it("keeps the student's own semester apart from the open ones round it", () => {
    expect(shape("open", 4)).toEqual([[1], [2], [3], [4], [5], [6]]);
  });

  it("names a semester's modules, says so where it is open and where the plan has ended", () => {
    const plan = planOf(ecoba, "open");
    expect(semesterLine(plan, 1)).toBe("1. Semester: BWL, Mathe, Datenanalyse, VWL, Jahresabschluss");
    expect(semesterLine(plan, 3)).toBe("3. Semester: je nach Variante");
    expect(semesterLine(plan, 9)).toBe("Der Musterplan endet mit dem 6. Semester, du bist im 9.");
  });

  it("follows the study start being picked where modules run every second year, and names none before", () => {
    const id = "bed-katholische-theologie-po2015";
    const third = (start: string | null) =>
      semesterLine(
        draftPlan({ programme: id, parts: [id] } as unknown as StudyProfile, start, "withoutThesis") ?? [],
        3,
      );
    expect(third("WS 2026/27")).toContain("Grundth. Glaube");
    expect(third("WS 2025/26")).toContain("Glaubensvollz.");
    expect(third(null)).toContain("Hauptstudium");
  });

  it("has something to draw for every programme of the app", () => {
    const bare = PROGRAMMES.filter(({ id }) => !planOf(study(id), "open").some((s) => s.blocks.length));
    expect(bare.map(({ id }) => id)).toEqual([]);
  });

  it("has no plan to draw, instead of an empty one, for a Variante the catalog has none for", () => {
    expect(planOrNone(study("msc-international-business-po2023"), "doubleDegreeWithLanguage")).toBeNull();
  });

  it("keeps the line to two lines of a phone for every programme, and counts what they don't hold", () => {
    const lines = PROGRAMMES.flatMap(({ id }) => {
      const one = study(id);
      return [...one.catalog.tracks.map((track) => track.id), "open"].flatMap((track) => {
        const plan = planOf(one, track);
        return [...plan.map(({ n }) => n), 20].map((n) => semesterLine(plan, n) ?? "");
      });
    });
    expect(lines.filter((line) => line.length > 84)).toEqual([]);
    expect(lines).toContain("1. Semester: Einf. Methodik, Einf. Antike, Einf. Neuzeit und 1 weiteres");
  });

  it("names a Staatsexamen's narrow blocks by their code where the name is cut, and never another degree's", () => {
    const law = planOf(study("stex-rechtswissenschaft-po2019"), "winter").flatMap((semester) => semester.blocks);
    const said = (code: string, width: number) =>
      law.filter((b) => b.code === code).flatMap((b) => blockLines(b, width, 1));
    expect(said("ÜF StR", 56)).toEqual(["ÜF StR"]);
    expect(said("FB BesVerwR", 56)).toEqual(["BesVerwR"]);
    expect(said("ÜF StR", 300)).not.toEqual(["ÜF StR"]);
    expect(planOf(ecoba, "economics").flatMap((semester) => semester.blocks.filter((b) => b.brief))).toEqual([]);
  });

  it("names a Staatsexamen's blocks only where a name has the width and the height, and every other degree's as before", () => {
    const law = planOf(study("stex-rechtswissenschaft-po2019"), "winter");
    const fits = (width: number, height: number, fontScale = 1) => namesFit(law, { width, height }, "proof", fontScale);
    // The app's default window on Windows, and a large iPad.
    expect([fits(530, 400), fits(618, 400)]).toEqual([false, true]);
    // An upright iPad's card: wide enough, but each block too low for a line (they stood blank); and larger text on the large one.
    expect([fits(760, 270), fits(760, 300), fits(760, 300, 1.35)]).toEqual([false, true, false]);
    expect(namesFit(planOf(ecoba, "economics"), { width: 200, height: 100 }, "ects", 1)).toBe(true);
  });

  it("fits a Staatsexamen's fullest semester into a phone's card, and says \"jetzt\" only where it stands whole", () => {
    const law = planOf(study("stex-rechtswissenschaft-po2019"), "winter");
    const fullest = Math.max(...law.map((semester) => semester.blocks.length));
    for (const area of [52, 76, 400]) {
      const { scale, gap } = blockScale(law, area, "proof");
      expect(fullest * scale).toBeLessThanOrEqual(area - 5);
      expect(scale - gap).toBeGreaterThanOrEqual(2);
    }
    expect(blockScale(planOf(ecoba, "economics"), 76, "ects").gap).toBe(3);
    expect([semesterLabel(4, 4, 25), semesterLabel(4, 4, 43), semesterLabel(5, 4, 43)]).toEqual([
      "4.",
      "4. jetzt",
      "5.",
    ]);
  });

  it("never says a Lehramt degree waits for a Variante: its thesis is one block, whichever subject it is written in", () => {
    const wrong = PROGRAMMES.filter(({ id }) => choosesThesisLater(study(id).profile)).flatMap(({ id }) => {
      const degree = headedDegree(study(id).profile);
      const slot = degree && partSlot(degree.frame);
      if (!degree || !slot) return [id];
      return partOptions(degree.frame, slot, [id]).flatMap((second) => {
        const blocks = planOf(study(id, withPart(degree, second.id)), "open").flatMap((semester) => semester.blocks);
        const theses = blocks.filter((block) => block.name === "Abschlussarbeit").length;
        const ects = blocks.reduce((sum, block) => sum + block.ects, 0);
        const whole =
          theses === 1 && ects === (id.startsWith("bed") ? 180 : 120) && !blocks.some((block) => block.open);
        return whole ? [] : [`${id} + ${second.id}: ${theses} theses, ${ects} ECTS`];
      });
    });
    expect(wrong).toEqual([]);
  });
});
