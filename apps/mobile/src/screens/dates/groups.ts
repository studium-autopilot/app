/** The student's exercise and tutorial groups on the date pages: names, the courses still asking for one, a series' course. */
import {
  titleKey,
  type CourseGroups,
  type CourseSeries,
  type GroupOffer,
  type MyGroup,
  type StudyEvent,
} from "@studium-autopilot/core";
import type { Tone } from "../../ui/text";

/** "4" → "Gruppe 4"; a name ("Gruppe 4", "Tutorium A") stays. */
export function groupLabel(group: string | undefined): string | null {
  return group ? (/^\d+$/.test(group) ? `Gruppe ${group}` : group) : null;
}

/**
 * This semester's courses with groups to pick from whose group neither Alma, ILIAS nor the student named, and that the student
 * didn't decline; also those whose group Alma cancelled (chosen or named by ILIAS), so the student picks another.
 */
export function missingGroups(courses: readonly CourseGroups[], semester: string): CourseGroups[] {
  return courses.filter(
    (course) =>
      course.semester === semester &&
      course.parallel &&
      !course.declined &&
      (course.mine === null || course.mine.cancelled === true),
  );
}

/** The student's group comes from Alma: the picker shows it and can't change it. What ILIAS says can be read wrongly. */
export function groupFixed(course: CourseGroups): boolean {
  return course.mine?.via === "alma";
}

/** Alma cancelled the student's group on ILIAS: the one ILIAS names, or every group its text fits. */
function iliasGroupCancelled(course: CourseGroups): boolean {
  if (course.mine?.via === "ilias") return course.mine.cancelled === true;
  if (course.iliasCancelled) return true;
  const cancelled = new Set(course.offers.flatMap((offer) => (offer.cancelled ? [offer.seriesId] : [])));
  return course.candidates.length > 0 && course.candidates.every((id) => cancelled.has(id));
}

/** What decides the student's group, in one sentence: Alma can't be overruled here, ILIAS and a choice can. */
export function groupIntro(course: CourseGroups): string {
  const name = course.mine?.label ?? "einer dieser Gruppen";
  if (course.mine?.via === "alma") return `Laut Alma bist du in ${name}. Ändern kannst du das in Alma.`;
  if (course.mine?.cancelled && !course.offers.some((offer) => !offer.cancelled))
    return "Laut Alma fallen alle Gruppen aus.";
  if (iliasGroupCancelled(course)) {
    if (course.mine?.via === "choice" && !course.mine.cancelled)
      return "Deine Gruppe laut ILIAS fällt laut Alma aus. Bis ILIAS eine andere nennt, gilt deine Wahl.";
    if (course.declined)
      return "Deine Gruppe laut ILIAS fällt laut Alma aus. Du hast angegeben, keine dieser Gruppen zu besuchen.";
    return "Deine Gruppe laut ILIAS fällt laut Alma aus. Wähle eine andere.";
  }
  if (course.mine?.cancelled) return "Deine gewählte Gruppe fällt laut Alma aus. Wähle eine andere.";
  if (course.mine?.via === "ilias") return `Laut ILIAS bist du in ${name}. Stimmt das nicht, wähle deine Gruppe.`;
  const corrected = course.ilias !== undefined && course.ilias !== course.mine?.seriesId;
  if (corrected && course.mine?.via === "choice")
    return "Du hast diese Gruppe statt der aus ILIAS gewählt. Nennt ILIAS später eine andere, gilt die.";
  if (course.mine?.via === "choice") return "Du hast diese Gruppe gewählt. Nennt ILIAS später deine Gruppe, gilt die.";
  if (course.declined) return "Du hast angegeben, keine dieser Gruppen zu besuchen.";
  if (new Set(course.candidates).size === 1)
    return "Laut ILIAS könnte es die markierte Gruppe sein. Wähle deine, dann zeigt deine Woche nur sie.";
  if (course.candidates.length)
    return "Laut ILIAS könnte es eine der markierten Gruppen sein. Wähle deine, dann zeigt deine Woche nur sie.";
  return "Wähle deine Gruppe, dann zeigt deine Woche nur sie.";
}

/**
 * A group's pills in the picker. ILIAS's candidates are marked only where they can be picked; where only cancelled groups fit,
 * the intro says ILIAS's group is cancelled.
 */
export function groupPills(course: CourseGroups, offer: GroupOffer): { label: string; tone: Tone }[] {
  const pills: { label: string; tone: Tone }[] = [];
  if (offer.cancelled) pills.push({ label: "fällt aus", tone: "warn" });
  if (myGroupOf(course, offer.seriesId)?.via === "ilias") pills.push({ label: "laut ILIAS", tone: "good" });
  else if (course.ilias === offer.seriesId && !groupFixed(course)) pills.push({ label: "laut ILIAS", tone: "neutral" });
  if (
    !groupFixed(course) &&
    course.mine?.via !== "ilias" &&
    !offer.cancelled &&
    course.candidates.includes(offer.seriesId)
  )
    pills.push({
      label: new Set(course.candidates).size === 1 ? "vielleicht diese" : "eine von diesen",
      tone: "neutral",
    });
  return pills;
}

/** The student's group a series of the course is: the one that counts, or their ILIAS group Alma cancelled beside it. */
export function myGroupOf(course: CourseGroups, seriesId: string): MyGroup | undefined {
  return [course.mine, course.iliasCancelled].find((group) => group?.seriesId === seriesId) ?? undefined;
}

/** The course a timetable series is a group of: one of its central groups, or the group Alma lists. */
export function courseOfSeries(courses: readonly CourseGroups[], seriesId: string): CourseGroups | undefined {
  return courses.find(
    (course) => course.mine?.seriesId === seriesId || course.offers.some((offer) => offer.seriesId === seriesId),
  );
}

/**
 * The student's group a registration of `event` is about (Alma's, ILIAS's or chosen), this semester: of the module, and of the
 * course the window enrolls in (Alma's: its kind and title, as B321 has two), so an exercise group doesn't answer for the
 * tutorial. Alma lists only the student's own groups, so any Alma series with a group is theirs. One Alma cancelled isn't one
 * they have.
 */
export function myGroupLabel(series: readonly CourseSeries[], semester: string, event: StudyEvent): string | null {
  if (event.moduleCode === undefined || event.registration?.kind === "exam") return null;
  const mine = series.find(
    (one) =>
      one.moduleCode === event.moduleCode &&
      one.semester === (event.enrollsIn?.semester ?? semester) &&
      (event.course === undefined || one.kind === event.course.kind) &&
      (event.enrollsIn === undefined || titleKey(one.title).includes(titleKey(event.enrollsIn.title))) &&
      (one.myGroup !== undefined || one.source === "alma") &&
      one.group !== undefined &&
      !one.cancelled,
  );
  return groupLabel(mine?.group);
}
