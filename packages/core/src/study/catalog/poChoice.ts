/**
 * Which Prüfungsordnung a student studies under. A programme can have two in force: the new one for students who start from its
 * first semester, the old one for those who started before and stay until its transition deadline, unless they switched to the new
 * one on application (the usual "Übergangsbestimmungen"). The study start therefore decides the default, and only a student who
 * started before the new PO has a choice. After an old PO's deadline its students continue under the next one by rule, so an
 * expired PO is never offered or chosen by default; a student already on it keeps it until they choose (ids are never removed).
 */
import type { IsoDate } from "../../time/isoDate";
import { compareSemesters, semesterOfDate, type SemesterName } from "../semester/semesterName";
import { PICKABLE_PROGRAMMES, PROGRAMMES, type Degree, type Programme, type ProgrammeId } from "./registry";

/** A programme across its POs, as the picker lists it: the newest PO's name, its POs newest first. */
export interface ProgrammeFamily {
  family: string;
  name: string;
  degree: Degree;
  faculty: Programme["faculty"];
  pos: readonly Programme[];
}

/** Newest first: by first semester, a PO without one counting as the oldest, then by name ("PO 2026" before "PO 2021"). */
function newestFirst(a: Programme, b: Programme): number {
  if (a.po.from !== b.po.from) {
    if (a.po.from === null) return 1;
    if (b.po.from === null) return -1;
    return compareSemesters(b.po.from, a.po.from);
  }
  return a.po.name < b.po.name ? 1 : a.po.name > b.po.name ? -1 : 0;
}

/** The programmes as families, in the order of `programmes` (the picker's: by degree, then by name). */
export function programmeFamilies(programmes: readonly Programme[] = PICKABLE_PROGRAMMES): ProgrammeFamily[] {
  const families: ProgrammeFamily[] = [];
  for (const programme of programmes) {
    const known = families.find((family) => family.family === programme.family);
    if (known) {
      const pos = [...known.pos, programme].sort(newestFirst);
      families[families.indexOf(known)] = { ...known, name: pos[0]?.name ?? known.name, pos };
    } else {
      families.push({
        family: programme.family,
        name: programme.name,
        degree: programme.degree,
        faculty: programme.faculty,
        pos: [programme],
      });
    }
  }
  return families;
}

const running = (programme: Programme, today: IsoDate) => programme.po.until === null || today <= programme.po.until;
const appliesTo = (programme: Programme, start: SemesterName) =>
  programme.po.from === null || compareSemesters(programme.po.from, start) <= 0;

/** Whether a study start lies before the first semester of every PO the app has of a programme, so it doesn't have the student's own. */
export function precedesPos(id: ProgrammeId, start: SemesterName): boolean {
  const own = PROGRAMMES.find((programme) => programme.id === id);
  return own !== undefined && !PROGRAMMES.some((one) => one.family === own.family && appliesTo(one, start));
}

/**
 * The POs a student who started in `studyStart` may study under on `today`, newest first: the one their start falls under and
 * every newer one they may have switched to, of those still running and already in force (a future PO whose first semester
 * hasn't started on `today` isn't offered for earlier starts or without a start, only once `studyStart` reaches it). Without a
 * study start every running PO in force on `today`. Never empty: where every PO has run out or lies ahead, the newest running
 * one, else the newest.
 */
export function poChoices(family: ProgrammeFamily, studyStart: SemesterName | null, today: IsoDate): Programme[] {
  const live = family.pos.filter((programme) => running(programme, today));
  const nowSemester = semesterOfDate(today);
  const asOf = studyStart !== null && compareSemesters(studyStart, nowSemester) > 0 ? studyStart : nowSemester;
  const started = live.filter((programme) => appliesTo(programme, asOf));
  const pool = started.length ? started : live;
  if (studyStart === null) return pool.length ? pool : family.pos.slice(0, 1);
  const own = pool.findIndex((programme) => appliesTo(programme, studyStart));
  // A start before every running PO's first semester: its old PO has run out, and its students are under the oldest running one.
  const choices = own === -1 ? pool : pool.slice(0, own + 1);
  return choices.length ? choices : family.pos.slice(0, 1);
}

/**
 * The PO the study start puts a student under: the newest whose first semester isn't after the start, of those still running
 * (the oldest running one where the start's own PO has run out); without a study start the newest.
 */
export function defaultPo(family: ProgrammeFamily, studyStart: SemesterName | null, today: IsoDate): ProgrammeId {
  const choices = poChoices(family, studyStart, today);
  const chosen = studyStart === null ? choices[0] : choices[choices.length - 1];
  return (chosen ?? family.pos[0])?.id ?? family.family;
}

/**
 * The student's PO after their study start changed from `before` to `after` (`before` = `after` checks a PO against its start).
 * A PO other than the one `before` put them under is a choice they made (a switch to a newer PO, or an old one kept past its
 * deadline), so it stays where the new start still allows it: among its choices, or past its deadline while the start is still
 * its own. A PO the start had put them under follows the new start. A programme with one PO, or an id the app doesn't have,
 * stays as it is.
 */
export function poForStart(
  id: ProgrammeId,
  before: SemesterName | null,
  after: SemesterName | null,
  today: IsoDate,
  families: readonly ProgrammeFamily[] = programmeFamilies(),
): ProgrammeId {
  const family = familyOf(id, families);
  if (!family || family.pos.length < 2) return id;
  const fallback = defaultPo(family, after, today);
  if (id === defaultPo(family, before, today)) return fallback;
  if (poChoices(family, after, today).some((programme) => programme.id === id)) return id;
  // Past its deadline, an old PO stays the student's until they choose (ids are never removed), while the start isn't under a newer one.
  const current = family.pos.find((programme) => programme.id === id);
  if (current && !running(current, today) && after !== null) {
    const own = family.pos.findIndex((programme) => appliesTo(programme, after));
    const allowed = own === -1 ? family.pos.length - 1 : own;
    if (family.pos.indexOf(current) <= allowed) return id;
  }
  return fallback;
}

/** The PO after the student picked `family` in the programme picker: theirs where it is that family's, else the start's. */
export function poOfFamily(
  family: ProgrammeFamily,
  current: ProgrammeId,
  studyStart: SemesterName | null,
  today: IsoDate,
): ProgrammeId {
  return family.pos.some((programme) => programme.id === current) ? current : defaultPo(family, studyStart, today);
}

/** The family a programme id belongs to, or undefined for an id the app doesn't have. */
export function familyOf(
  id: ProgrammeId,
  families: readonly ProgrammeFamily[] = programmeFamilies(),
): ProgrammeFamily | undefined {
  return families.find((family) => family.pos.some((programme) => programme.id === id));
}
