/**
 * The degree the university has on record for the student (Alma's page "Meine Studiengänge"), matched to the app's catalogs. The
 * record says less than a catalog's name: its heading is "Bachelor" for a B.Sc., a B.A. and a B.Ed. alike. So a subject counts as
 * found only where exactly one catalog fits everything the record says; otherwise the student chooses, and a match is only ever
 * an offer they confirm.
 *
 * Lehramt needs its own evidence, because the app lacks some of the programmes that share a name with a Lehramt subject: a
 * "Bachelor" in "Mathematik" is most likely the B.Sc. the app doesn't have, although Lehramt is the only catalog of that name.
 */
import { degreeOf, partsOfPick } from "./degree";
import { PICKABLE_PROGRAMMES, type Programme, type ProgrammeId } from "./registry";
import { nameKey } from "./universityProgrammes";

/** One row of a degree: a subject with its regulations. */
export interface RecordedSubject {
  /** Without its degree ("International Economics"). */
  name: string;
  /** What the subject is in the degree, in the record's word ("Hauptfach"). */
  mark: string;
  poYear: number | null;
  /** The Fachsemester. */
  semester: number | null;
}

export interface RecordedDegree {
  /** "Bachelor - Erststudium". */
  heading: string;
  subjects: readonly RecordedSubject[];
}

export type SubjectMatch =
  | { kind: "exact"; programme: ProgrammeId }
  /** The programme is certain, but its PO isn't in the app or not on record. */
  | { kind: "po"; family: string }
  /** These fit, and nothing on record decides between them or against a programme the app lacks. */
  | { kind: "unsure"; families: readonly string[] }
  | { kind: "none" };

export interface DegreeMatch {
  /** In the record's order, without the Bildungswissenschaften, which every Lehramt degree has. */
  subjects: readonly { name: string; match: SubjectMatch }[];
  /** The profile's programme and parts where every subject is `exact` and they go together; null: the student chooses. */
  prefill: { programme: ProgrammeId; parts?: readonly ProgrammeId[] } | null;
  /** The Fachsemester of the programme, the record's first subject where there is no `prefill`. */
  semester: number | null;
}

type Level = "bachelor" | "master";

const EDUCATION_SUBJECTS = new Set(["bildungswissenschaften", "bildungswissenschaft", "allgemeinbildung"]);
/** Lehramt degrees beside the Gymnasium's, which share its subjects' names and aren't in the app. */
const OTHER_TEACHING = /beruflich|erweiterungsfach|quereinstieg/i;

/**
 * Names the record may use for a programme besides its own: the university has two Psychologie programmes at each level, and how
 * the record tells them apart is unknown, so the short name stands for both.
 */
const ALSO_RECORDED: Readonly<Record<string, readonly string[]>> = {
  "bsc-psychologie-polyvalent": ["Psychologie"],
  "msc-klinische-psychologie-und-psychotherapie": ["Psychologie", "Klinische Psychologie und Psychotherapie"],
};

const isMajor = (subject: RecordedSubject) => nameKey(subject.mark) === "hauptfach";
const isMinor = (subject: RecordedSubject) => nameKey(subject.mark) === "nebenfach";

function levelOf(heading: string): Level | null {
  if (OTHER_TEACHING.test(heading)) return null;
  const bachelor = /\bbachelor\b|\bb\.\s?(?:sc|a|ed)\b/i.test(heading);
  const master = /\bmaster\b|\bm\.\s?(?:sc|a|ed)\b/i.test(heading);
  return bachelor === master ? null : bachelor ? "bachelor" : "master";
}

/** Whether the degree is a Lehramt one; null where the record doesn't tell. */
function teachingOf(degree: RecordedDegree, subjects: readonly RecordedSubject[]): boolean | null {
  const { heading } = degree;
  if (/\beducation\b|lehramt|\b[bm]\.\s?ed\b/i.test(heading) || subjects.length < degree.subjects.length) return true;
  if (/\bof (?:science|arts)\b|\b[bm]\.\s?(?:sc|a)\b/i.test(heading) || subjects.some(isMinor)) return false;
  // Only Lehramt has two subjects of equal rank.
  return subjects.length > 1 && subjects.every(isMajor) ? true : null;
}

const levelOfProgramme = (programme: Programme): Level =>
  programme.degree === "master" || (programme.degree === "teaching" && programme.name.startsWith("M.Ed."))
    ? "master"
    : "bachelor";

const poYearOf = (programme: Programme) => Number(/-po(\d{4})$/.exec(programme.id)?.[1]);

/** A name and each side of its slash, which separates a translation ("Koreanistik/Korean Studies") or a second word for it. */
const spellings = (name: string): string[] => [name, ...name.split("/")].map(nameKey).filter(Boolean);

const namesOf = new Map<ProgrammeId, ReadonlySet<string>>(
  PICKABLE_PROGRAMMES.map((programme) => {
    const bare = programme.name
      .replace(/^(?:[BM]\.(?:Sc|A|Ed)\.|Nebenfach|Master of)\s+/, "")
      .replace(/^Lehramt Gymnasium, Fach\s+/, "")
      .replace(/\s+\((?:Bachelor|M\.A\.)\)$/, "");
    const also = ALSO_RECORDED[programme.family] ?? [];
    const part = programme.part ? [programme.part.name] : [];
    // A subtitle after a dash may be missing on record.
    const names = [bare, bare.split(/\s[–-]\s/)[0] ?? bare, ...part, ...also];
    return [programme.id, new Set(names.flatMap(spellings))];
  }),
);

function matchSubject(subject: RecordedSubject, level: Level | null, teaching: boolean | null): SubjectMatch {
  const wanted = spellings(subject.name);
  const fitting = PICKABLE_PROGRAMMES.filter(
    (programme) =>
      levelOfProgramme(programme) === level &&
      (teaching === null || (programme.degree === "teaching") === teaching) &&
      !(isMinor(subject) && programme.degree !== "minor") &&
      !(isMajor(subject) && programme.degree === "minor") &&
      wanted.some((name) => namesOf.get(programme.id)?.has(name)),
  );
  const [first] = fitting;
  if (!first) return { kind: "none" };
  const families = [...new Set(fitting.map((programme) => programme.family))];
  const ofYear = fitting.filter((programme) => poYearOf(programme) === subject.poYear);
  const certain = (programme: Programme) => programme.degree !== "teaching" || teaching === true;
  const [only] = ofYear;
  if (only && ofYear.length === 1 && certain(only)) return { kind: "exact", programme: only.id };
  if (!only && families.length === 1 && certain(first)) return { kind: "po", family: first.family };
  return { kind: "unsure", families };
}

export function matchRecordedDegree(degree: RecordedDegree): DegreeMatch {
  const chosen = degree.subjects.filter((subject) => !EDUCATION_SUBJECTS.has(nameKey(subject.name)));
  const level = levelOf(degree.heading);
  const teaching = teachingOf(degree, chosen);
  const subjects = chosen.map((subject) => ({
    name: subject.name,
    match: matchSubject(subject, level, teaching),
  }));
  const headAt = Math.max(
    0,
    chosen.findIndex((subject) => !isMinor(subject)),
  );
  const ids = subjects.flatMap(({ match }) => (match.kind === "exact" ? [match.programme] : []));
  const prefill =
    ids.length === subjects.length
      ? prefillOf(
          ids[headAt],
          ids.filter((_, i) => i !== headAt),
        )
      : null;
  return { subjects, prefill, semester: chosen[headAt]?.semester ?? null };
}

/** The degree headed by `head` with the one other subject it may have; null where they don't go together. */
function prefillOf(head: ProgrammeId | undefined, others: readonly ProgrammeId[]): DegreeMatch["prefill"] {
  const programme = PICKABLE_PROGRAMMES.find((candidate) => candidate.id === head);
  // A Nebenfach without its Hauptfach on record is no whole degree.
  if (!programme || programme.degree === "minor" || others.length > 1) return null;
  const [other] = others;
  if (other !== undefined) {
    const parts = degreeOf({ programme: programme.id, parts: [programme.id, other] })?.parts;
    return parts?.includes(other) ? { programme: programme.id, parts } : null;
  }
  const parts = partsOfPick({}, programme.id);
  return { programme: programme.id, ...(parts ? { parts } : {}) };
}
