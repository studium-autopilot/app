/**
 * Alma's page "Belegungen", read once a day by the app's own refreshes: an Alma run (login, one GET, logout)
 * takes several requests 2 s apart, and the background task's seconds go to the documents. The page is only of use while the app
 * is open anyway, and opening it refreshes. A failed read keeps the last one and is tried again with the next refresh; a page the
 * reader doesn't know counts as read (`unknown`), shows nothing and goes to the refresh log, as do units it doesn't model. The
 * refresh reads it while the documents sync (Alma and ILIAS each have their own throttle; their logins take turns).
 */
import { nextSemester, type IsoDate } from "@studium-autopilot/core";
import type { Alma, AlmaExamEntry } from "@studium-autopilot/uni";
import type { EnrollmentCheck, EnrollmentPage, FeedLog, RefreshProblem } from "../state/connections";
import type { FeedResult } from "./feeds";
import { problemOfError, problemOfRead } from "./problems";
import { reach } from "./refreshStatus";
import { setDevice, type Runtime } from "./runtime";
import type { UniAccess } from "./uniAccess";

/** What a refresh takes from one read: its problem, its lines in the refresh log, and whether it read something new. */
export interface EnrollmentStep {
  problem: RefreshProblem | null;
  log: Partial<FeedLog>;
  reached: number;
}

export const NO_ENROLLMENTS: EnrollmentStep = { problem: null, log: {}, reached: 0 };

/** The refresh's read: stored as the device's, and counted as reached. */
export async function enrollmentStep(
  rt: Runtime,
  access: Pick<UniAccess, "alma">,
  today: IsoDate,
): Promise<EnrollmentStep> {
  const enrollments = await checkEnrollments(access.alma, today);
  if (enrollments.kind === "problem") return { problem: enrollments.problem, log: {}, reached: 0 };
  if (enrollments.kind !== "ok") return NO_ENROLLMENTS;
  reach(rt);
  await setDevice(rt, "enrollments", withEarlier(enrollments.value, rt.device.enrollments));
  return { problem: null, log: enrollmentLog(enrollments.value), reached: 1 };
}

/**
 * A read with the registrations of the reads before it that it doesn't withdraw (`withdrawn`), so an exam's day stays where the
 * page says nothing about it.
 */
export function withEarlier(now: EnrollmentCheck, before: EnrollmentCheck | null): EnrollmentCheck {
  if (!before) return now;
  const pages = [{ on: before.on, semester: before.semester, exams: before.exams }, ...(before.earlier ?? [])];
  const earlier = pages.flatMap((page) => {
    const exams = (page.exams ?? []).filter((exam) => !withdrawn(exam, page, now));
    return exams.length ? [{ ...page, exams }] : [];
  });
  return earlier.length ? { ...now, earlier } : now;
}

/**
 * Whether a read takes an earlier registration away: it lists the same exam anew (moved, refused), or its semester's page no
 * longer lists one whose day is still ahead (one whose day has passed was written). A page the app can't read withdraws nothing,
 * one without a semester only what it lists anew, and the next semester's page nothing else of the semester before, whose
 * Nachholtermine run into April.
 */
function withdrawn(exam: AlmaExamEntry, page: EnrollmentPage, now: EnrollmentCheck): boolean {
  const semester = exam.semester ?? page.semester;
  // Without a semester it dates nothing (`withAlmaExams`).
  if (semester === null) return true;
  if (now.state === "unknown") return false;
  const anew = (now.exams ?? []).some((row) => {
    const its = row.semester ?? now.semester;
    // A row whose semester the app can't read dates nothing either: it replaces the day only where it says otherwise.
    const same = row.status !== "other" && row.dates.join() === exam.dates.join();
    return row.title === exam.title && (its === null ? !same : its === semester);
  });
  if (anew || now.semester === null) return anew;
  const shown = page.semester ?? semester;
  if (shown === now.semester) return exam.dates.some((day) => day >= now.on);
  return shown !== nextSemester(now.semester, -1);
}

/** One read, on `today`; the refresh skips it when the stored one is today's. */
export async function checkEnrollments(
  alma: Pick<Alma, "enrollments">,
  today: IsoDate,
): Promise<FeedResult<EnrollmentCheck>> {
  try {
    const read = await alma.enrollments();
    if (read.kind === "login-failed" || read.kind === "unavailable")
      return { kind: "problem", problem: problemOfRead(read, "alma") };
    if (read.kind !== "ok") return { kind: "ok", value: { on: today, state: "unknown", semester: null } };
    const { value } = read;
    if (value.kind === "none") return { kind: "ok", value: { on: today, state: "none", semester: value.semester } };
    return {
      kind: "ok",
      value: { on: today, state: "entries", semester: value.semester, exams: value.exams, others: value.others },
    };
  } catch (error) {
    return { kind: "problem", problem: problemOfError(error, "alma") };
  }
}

/** What the refresh log keeps of a read: its state, and the units the app doesn't model, when there are any. */
export function enrollmentLog(check: EnrollmentCheck): Pick<FeedLog, "enrollments" | "enrollmentOthers"> {
  return check.others?.length
    ? { enrollments: check.state, enrollmentOthers: check.others.length }
    : { enrollments: check.state };
}
