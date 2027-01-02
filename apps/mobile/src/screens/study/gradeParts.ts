/** The weighted parts of the Gesamtnote, as `GradeCard` lists them. Pure, on core's grade rules. */
import {
  gradeGroups,
  overallGrade,
  trackRules,
  type GradeScale,
  type ProgrammeCatalog,
  type StudyData,
} from "@studium-autopilot/core";

export interface GradePart {
  /** The blocks of the group as the regulations name them: "Schwerpunktbereiche und Bachelorarbeit". */
  name: string;
  weight: number;
  /** On the part's own scale where it has one (`scale`), else the degree's. */
  mean: number | null;
  /** A part on its own scale (a Nebenfach in Punkten); its degree has no Gesamtnote. */
  scale?: GradeScale;
  /** The decimals `mean` is shown with: a part's Fachnote keeps its own (a KRPO Nebenfach's two), a group the Gesamtnote's. */
  decimals: number;
  /** ECTS graded so far, and the ECTS the group ends with. */
  graded: number;
  total: number;
  /** The Fachnoten a part is made of, where each is cut on its own (Pharmazie's Erster Abschnitt). */
  subjects?: readonly { name: string; mean: number | null }[];
}

/** The thesis where the frame weighs it on its own, as Einstellungen' row asks for its subject. */
const THESIS_PART = "Abschlussarbeit";

/**
 * The weighted groups of the Gesamtnote with the names of their blocks, the smaller share first (a plain average: one group). A
 * degree made of parts has its parts instead, in the frame's order: each part's Fachnote by its name, and the thesis where the
 * frame weighs it on its own (Lehramt).
 */
export function gradeParts(study: StudyData): GradePart[] {
  const rules = trackRules(study.catalog, study.profile.track);
  const parts = rules.grade.parts;
  const blockName = (id: string) => rules.blocks.find((block) => block.id === id)?.name ?? id;
  if (parts) {
    const groups = gradeGroups(study.catalog, study.modules, study.profile.track, study.courses);
    const grades = overallGrade(study.catalog, study.modules, study.profile.track, study.courses).parts ?? [];
    return grades.map((grade, index) => {
      const part = parts[index];
      const own = (part?.groups ?? []).flatMap((group) => groups[group] ?? []);
      const scale = grade.part === "thesis" ? undefined : study.catalog.composition?.parts[grade.part]?.scale?.grades;
      return {
        name:
          grade.part === "thesis"
            ? THESIS_PART
            : (part?.name ?? study.catalog.composition?.parts[grade.part]?.name ?? ""),
        weight: grade.weight,
        mean: grade.mean,
        decimals: part?.decimals ?? study.catalog.grades.decimals,
        ...(scale ? { scale } : {}),
        graded: grade.ects,
        total: own.reduce((total, group) => total + group.total, 0),
        ...(part?.groupDecimals === undefined
          ? {}
          : { subjects: own.map(({ blocks, mean }) => ({ name: blocks.map(blockName).join(", "), mean })) }),
      };
    });
  }
  const names = (ids: readonly string[]) => {
    const all = ids.map(blockName);
    return all.length > 1 ? `${all.slice(0, -1).join(", ")} und ${all[all.length - 1]}` : (all[0] ?? "");
  };
  // A group that ends with no ECTS and has no grade weighs nothing: a Wahlpflicht alternative not chosen (Nebenfach
  // Rechtswissenschaft's large module, or the small one with Grundlagen des Rechts) would read "0 %, 0 / 0 ECTS benotet".
  return gradeGroups(study.catalog, study.modules, study.profile.track, study.courses)
    .filter((group) => group.total > 0 || group.mean !== null)
    .map((group) => ({
      name: names(group.blocks),
      weight: group.weight,
      mean: group.mean,
      decimals: study.catalog.grades.decimals,
      graded: group.ects,
      total: group.total,
    }))
    .sort((a, b) => a.weight - b.weight);
}

/** The Gesamtnote may still move by a part of its own: one without a grade yet, or one the app has no catalog for. */
export function gradeProvisional(parts: readonly GradePart[], catalog: ProgrammeCatalog): boolean {
  return (
    (parts.length > 1 && parts.some((part) => part.mean === null)) || (catalog.composition?.missing ?? []).length > 0
  );
}
