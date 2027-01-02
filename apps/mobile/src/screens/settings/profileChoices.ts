import {
  compareSemesters,
  compareText,
  nextSemester,
  partSlot,
  precedesPos,
  programmeFamilies,
  PROGRAMMES,
  semesterOfDate,
  type Degree,
  type DegreeParts,
  type Faculty,
  type IsoDate,
  type PartRole,
  type PoValidity,
  type Programme,
  type ProgrammeId,
  type ProgrammeCatalog,
  type ProgrammeFamily,
  type SemesterName,
  type TrackChoice,
} from "@studium-autopilot/core";
import { fullDate, joinParts, TRACK_OPEN } from "../../ui/text";

/** The current winter semester (in a summer semester the one before): the default study start. */
export function defaultStudyStart(today: IsoDate): SemesterName {
  const current = semesterOfDate(today);
  return current.startsWith("WS") ? current : nextSemester(current, -1);
}

/**
 * Study starts to choose from: the last six years up to the coming semester, newest first, and six more at a time until every
 * semester of `reach` is among them (the chosen start, and how far back the student opened the list).
 */
export function studyStartChoices(today: IsoDate, reach: readonly SemesterName[] = []): SemesterName[] {
  const latest = nextSemester(semesterOfDate(today), 1);
  let last = nextSemester(latest, -12);
  while (reach.some((name) => compareSemesters(name, last) < 0)) last = nextSemester(last, -12);
  const choices: SemesterName[] = [];
  for (let name = latest; compareSemesters(name, last) >= 0; name = nextSemester(name, -1)) choices.push(name);
  return choices;
}

/**
 * For a study start before the first semester of every PO the app has of a programme: that it has none for it and which one it
 * counts by, so a newer PO never passes for the student's own. Null where the start falls under one.
 */
export function olderPoNote(id: ProgrammeId, start: SemesterName): string | null {
  const used = PROGRAMMES.find((programme) => programme.id === id);
  if (!used || !precedesPos(id, start)) return null;
  const since = used.po.from ? ` (seit ${used.po.from})` : "";
  return `Für ${used.part?.name ?? used.name} mit Studienbeginn ${start} hat die App keine Prüfungsordnung. Sie rechnet nach der ${used.po.name}${since}. Gilt für dich eine ältere, können Module, ECTS, Note und Fristen abweichen.`;
}

/** The programme's Varianten and "noch offen"; none where it has a single Variante, which is chosen from the start. */
export function trackChoices(catalog: Pick<ProgrammeCatalog, "tracks">): { key: TrackChoice; label: string }[] {
  if (catalog.tracks.length < 2) return [];
  return [...catalog.tracks.map((t) => ({ key: t.id, label: t.name })), { key: "open", label: TRACK_OPEN }];
}

/**
 * Semesters to mark as Urlaubssemester: from the study start (without one, the current semester) to the coming one, plus any
 * already marked outside that range, so it can be unmarked.
 */
export function leaveChoices(
  studyStart: SemesterName | null,
  today: IsoDate,
  marked: readonly SemesterName[],
): SemesterName[] {
  const latest = nextSemester(semesterOfDate(today), 1);
  const choices = new Set(marked);
  for (let name = studyStart ?? semesterOfDate(today); compareSemesters(name, latest) <= 0; name = nextSemester(name))
    choices.add(name);
  return [...choices].sort(compareSemesters);
}

const DEGREE_LABEL: Readonly<Record<Degree, string>> = {
  bachelor: "Bachelor",
  master: "Master",
  teaching: "Lehramt",
  minor: "Nebenfach",
};

/** The faculties as students say them, in the picker's order (alphabetical). */
const FACULTY_LABEL: Readonly<Record<Faculty, string>> = {
  evtheol: "Evangelische Theologie",
  zith: "Islamische Theologie",
  jura: "Jura",
  kaththeol: "Katholische Theologie",
  mathnat: "Mathematik und Naturwissenschaften",
  med: "Medizin",
  phil: "Philosophische Fakultät",
  wiso: "Wirtschafts- und Sozialwissenschaften",
};
const FACULTY_ORDER = Object.keys(FACULTY_LABEL) as Faculty[];

/** A row of the picker: a programme under one of its names. */
export interface PickerRow {
  name: string;
  family: ProgrammeFamily;
}

export interface PickerGroup {
  degree: Degree;
  label: string;
  /** The tab's programmes by faculty, by name; `label` only where the tab holds more than one faculty. */
  sections: { faculty: Faculty; label: string | null; rows: PickerRow[] }[];
}

/** A programme's names, the current one first: two for a renamed programme, whose POs carry both (`renamedTo`). */
function familyNames(family: ProgrammeFamily): string[] {
  return [...new Set([family.name, ...family.pos.map((programme) => programme.name)])];
}

/**
 * The picker's tabs, Bachelor · Master · Lehramt · Nebenfach, in the order the list has them: each programme once (its POs are
 * asked for later where two fit), under its faculty where a tab has several, so a student finds theirs among sixty. A renamed
 * programme stands under each of its names, so a student finds it by the one they know (Philip, 12.12.).
 */
export function programmeGroups(families: readonly ProgrammeFamily[]): PickerGroup[] {
  const groups: { degree: Degree; label: string; families: ProgrammeFamily[] }[] = [];
  for (const family of families) {
    const group = groups.find((g) => g.degree === family.degree);
    if (group) group.families.push(family);
    else groups.push({ degree: family.degree, label: DEGREE_LABEL[family.degree], families: [family] });
  }
  return groups.map(({ degree, label, families: inTab }) => {
    const faculties = FACULTY_ORDER.filter((faculty) => inTab.some((family) => family.faculty === faculty));
    const sections = faculties.map((faculty) => ({
      faculty,
      label: faculties.length > 1 ? FACULTY_LABEL[faculty] : null,
      rows: inTab
        .filter((family) => family.faculty === faculty)
        .flatMap((family) => familyNames(family).map((name) => ({ name, family })))
        .sort((a, b) => compareText(a.name, b.name)),
    }));
    return { degree, label, sections };
  });
}

/** The slot of a degree's part as students say it, the part step's and its row's title. */
export const PART_SLOT_LABEL: Readonly<Record<PartRole, string>> = {
  major: "Hauptfach",
  minor: "Nebenfach",
  subject: "Zweites Fach",
  education: "Bildungswissenschaften",
};

/** A degree's slot with no catalog yet, where its part's name would stand. */
export const PART_MISSING = "Noch nicht in der App";

/** The degree's part in the part step's slot, the first part aside (a Lehramt subject's slot is its own); undefined while missing. */
export function partInSlot(degree: DegreeParts): ProgrammeId | undefined {
  const slot = partSlot(degree.frame);
  return degree.parts.slice(1).find((id) => PROGRAMMES.find((p) => p.id === id)?.part?.role === slot?.role);
}

/** A part family's short names, newest first: two for a renamed part programme, whose POs carry both (`renamedTo`). */
function partNames(family: ProgrammeFamily): string[] {
  return [
    ...new Set(
      family.pos.length ? family.pos.map((programme) => programme.part?.name ?? programme.name) : [family.name],
    ),
  ];
}

/**
 * The part step's rows: the catalogs that may fill the slot (`partOptions`) as one row per subject name under its short name
 * ("Betriebswirtschaftslehre", not "Nebenfach Betriebswirtschaftslehre (Bachelor)": the step says which slot), expanding renamed
 * part programmes under both names like `programmeGroups`, its POs left to the study start; under its faculty where the list holds
 * several, as the programme picker.
 */
export function partSections(
  options: readonly Programme[],
): { faculty: Faculty; label: string | null; rows: PickerRow[] }[] {
  const families = programmeFamilies(options);
  const faculties = FACULTY_ORDER.filter((faculty) => families.some((family) => family.faculty === faculty));
  return faculties.map((faculty) => ({
    faculty,
    label: faculties.length > 1 ? FACULTY_LABEL[faculty] : null,
    rows: families
      .filter((family) => family.faculty === faculty)
      .flatMap((family) => partNames(family).map((name) => ({ family, name })))
      .sort((a, b) => compareText(a.name, b.name)),
  }));
}

/**
 * Under a programme's former name, what it is called now: "Heißt seit WS 2026/27 Soziale Arbeit und Weiterbildung" (the degree
 * left out where both names carry it), so the two rows read as one programme; null under its current name.
 */
export function renamedLine({ name, family }: PickerRow): string | null {
  if (name === family.name) return null;
  const since = family.pos.filter((programme) => programme.name === family.name).at(-1)?.po.from;
  const now = rowNames([name, family.name])[1] ?? family.name;
  return since ? `Heißt seit ${since} ${now}` : `Heißt jetzt ${now}`;
}

/**
 * A PO as the PO step and the Prüfungsordnung row name it: "PO 2018", for a renamed programme with the name it carries under
 * that PO ("PO 2018 (B.A. Erziehungswissenschaft)"), so the student sees which one was theirs.
 */
export function poLabel(family: ProgrammeFamily, programme: Programme): string {
  return familyNames(family).length > 1 ? `${programme.po.name} (${programme.name})` : programme.po.name;
}

/** Under the Prüfungsordnung row: until when its student may ask for the next PO, else what the PO decides. */
export function poDetail(po: PoValidity | undefined, today: IsoDate): string {
  const change = po?.changeBy;
  return change && today <= change.date
    ? `Wechsel in die ${change.to} auf Antrag bis ${fullDate(change.date)}`
    : "Nach ihr zählen Module, ECTS und Note";
}

/** When a PO applies, under its name: "Seit WS 2018/19 · gilt bis 30.09.2027"; null where the app knows neither. */
export function poMeta(po: PoValidity): string | null {
  const line = joinParts(po.from ? `seit ${po.from}` : null, po.until ? `gilt bis ${fullDate(po.until)}` : null);
  return line ? line.charAt(0).toUpperCase() + line.slice(1) : null;
}

/**
 * Programme names as rows under their degree's tab: without the first word when every name of the tab starts with it (e.g.
 * "Nebenfach" under Nebenfach), since the tab says it; kept where they differ (B.Sc./B.A. under Bachelor, M.Sc./M.A. under
 * Master, B.Ed./M.Ed. under Lehramt) and for a tab of one.
 */
export function rowNames(names: readonly string[]): string[] {
  const first = (name: string) => name.split(" ", 1)[0] ?? "";
  const shared =
    names.length > 1 && names.every((name) => name.includes(" ") && first(name) === first(names[0] ?? ""))
      ? first(names[0] ?? "")
      : null;
  return names.map((name) => (shared ? name.slice(shared.length + 1) : name));
}
