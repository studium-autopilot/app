/**
 * Alma's page "Belegungen" (docs/uni-access.md), read once a day by the app's own refreshes: an Alma run (login, one GET, logout)
 * takes several requests 2 s apart, and the background task's seconds go to the documents. The page is only of use while the app
 * is open anyway, and opening it refreshes. A failed read keeps the last one and is tried again with the next refresh; a page the
 * reader doesn't know counts as read (`unknown`), shows nothing and goes to the refresh log, as do units it doesn't model. The
 * refresh reads it while the documents sync (Alma and ILIAS each have their own throttle; their logins take turns).
 */
import type { IsoDate } from "@studium-autopilot/core";
import type { Alma } from "@studium-autopilot/uni";
import type { EnrollmentCheck, FeedLog, RefreshProblem } from "../state/connections";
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
  await setDevice(rt, "enrollments", enrollments.value);
  return { problem: null, log: enrollmentLog(enrollments.value), reached: 1 };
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
