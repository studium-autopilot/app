/**
 * The connections part of the store contract (`store.ts`): the Uni-Login, the refresh and its log, Alma's page "Belegungen",
 * the central data and the notifications.
 */
import type { DegreeMatch, IsoDate, SemesterName } from "@studium-autopilot/core";
import type { AlmaExamEntry, AlmaOtherEntry, SyncProgress } from "@studium-autopilot/uni";

export type LoginState = "none" | "checking" | "verified" | "rejected" | "paused" | "interactive";

/** Problems the screens turn into one German sentence; never a raw error text. */
export type RefreshProblem =
  | "offline"
  /** ILIAS or Alma got no answer while the university's website did: outside the university network without eduVPN. */
  | "vpn-required"
  | "ilias-changed"
  | "alma-changed"
  | "login-rejected"
  | "login-paused"
  | "login-interactive"
  | "rate-limited"
  | "server"
  | "storage-full"
  /** Android: the folder the student picked for the files is gone (an SD card taken out, deleted or renamed outside the app). */
  | "folder-gone";

/**
 * With the problem "vpn-required": which of ILIAS and Alma got no answer while the university's website did, so the hint names
 * only those. A refresh of the documents alone asks only ILIAS and keeps Alma as the last refresh found it.
 */
export type ClosedServices = "ilias" | "alma" | "both";

export type RefreshStep = "central" | "calendar" | "timetable" | "enrollments" | "documents";

/**
 * How a refresh ended, for the pull that asked for it: `done` without a problem; `partial` when something came from ILIAS or Alma
 * but a problem stayed (the page's line names it); `failed` when nothing came from them (outside the university network without
 * eduVPN, offline, a refused login) or, without a login, the central data didn't come.
 */
export type RefreshOutcome = "done" | "partial" | "failed";

/** "user": pull-to-refresh and the button; "auto": app start and foreground; "background": the background task. */
export type RefreshKind = "user" | "auto" | "background";

/** One finished refresh, for the list of recent refreshes in Einstellungen (when the background task really ran). */
export interface RefreshRun {
  kind: RefreshKind;
  startedAt: number;
  ms: number;
  problem: RefreshProblem | null;
  /** With the problem "vpn-required": the services it found closed (runs logged before had none). */
  closed?: ClosedServices;
  /** iOS ended the background task before the refresh was done. */
  expired: boolean;
  /** Documents downloaded in this run. */
  downloads: number;
  /**
   * ILIAS objects of a type the app doesn't know, listed in this run (`SyncReport.unknownTypes`): they still show as items, and
   * the log says so ("2 Einträge einer unbekannten Art"). Runs logged before had none.
   */
  unknownItems?: number;
  /** A step that threw (a bug or a storage error): the step and the error's name, never its message. */
  failure: { step: string; error: string } | null;
  /** It read nothing from ILIAS or Alma (runs logged before didn't say). */
  unreached?: true;
  /** What the calendar feeds held, when they were read (runs logged before had none). */
  feeds?: FeedLog;
  /**
   * The documents stopped at their budget with this much work left for later (`SyncReport.pending`: containers and downloads);
   * the background task's rounds go on while it shrinks.
   */
  left?: number;
}

/** Per feed: what it held beside what the app shows. A change there is the first sign that a feed changed. */
export interface FeedLog {
  /** Deadlines read, those of a kind the reader doesn't know (kept as written), other dates read, ICS warnings. */
  ilias?: { deadlines: number; unknownKind: number; dates: number; warnings: number };
  /** Sessions read, all-day entries skipped, ICS warnings. */
  alma?: { sessions: number; allDaySkipped: number; warnings: number };
  /** Alma's page "Belegungen", when the refresh read it. */
  enrollments?: EnrollmentCheck["state"];
  /** Its units of a kind the app doesn't model (shown as items to open in Alma). */
  enrollmentOthers?: number;
}

/**
 * The last read of Alma's page "Belegungen": `none` when it listed nothing for `semester`, so the courses Alma's timetable
 * has for that semester are only bookmarked ("vorgemerkt"); `entries` with what it listed; `unknown` for a page the app can't
 * read.
 */
export interface EnrollmentCheck {
  /** The Berlin day of the read: one a day. */
  on: IsoDate;
  state: "none" | "entries" | "unknown";
  semester: SemesterName | null;
  /** With `entries`: the exam registrations, as the reader gave them. */
  exams?: readonly AlmaExamEntry[];
  /** With `entries`: the units the app doesn't model, by caption. */
  others?: readonly AlmaOtherEntry[];
  /** What earlier reads listed and this one couldn't withdraw (`withEarlier`): only for the exams' days (`withAlmaExams`). */
  earlier?: readonly EnrollmentPage[];
}

/** The exam registrations of one read. */
export type EnrollmentPage = Pick<EnrollmentCheck, "on" | "semester" | "exams">;

/** When each feed was last read with success, for this account; null: never. */
export interface FeedsReadAt {
  ilias: number | null;
  alma: number | null;
}

export interface ConnectionsSnapshot {
  /** `stored`: in the Keychain, whatever its state; it can be signed out even while rejected or paused. */
  uniLogin: {
    state: LoginState;
    stored: boolean;
    userName: string | null;
    pausedUntil: number | null;
    /** While `state` is "interactive": what the university wants in the browser. */
    interactive: "consent" | "mfa" | null;
  };
  refresh: {
    running: boolean;
    step: RefreshStep | null;
    /**
     * The documents step of the running refresh: pages read and still to read, files downloaded and waiting (`SyncProgress`). Kept
     * through the steps after it; null before it.
     */
    progress: SyncProgress | null;
    /**
     * A step of the running refresh read something from ILIAS or Alma (a feed, Belegungen, ILIAS's memberships page): the
     * connection works and the login holds, so the sync note's bar turns from waiting into how far the refresh is (`syncNote.ts`).
     */
    connected: boolean;
    /** Files the last refresh downloaded, for its ending ("Aktualisiert · 12 Unterlagen geladen"); 0 while one runs. */
    downloaded: number;
    /** Refreshes started since launch: a run that started and ended between two renders still ends the sync note (`noteAfter`). */
    runs: number;
    /** The downloads' count has shown in the running refresh: it stays to the run's end, also through a later listing (`refreshFiles`). */
    counted: boolean;
    /** The student asked for the running refresh, or the last one once it ended (a pull or "Aktualisieren", also one that joined it). */
    watched: boolean;
    /**
     * The running refresh started from the check while the app is open: nothing on the screen says so, and what the last one found
     * (no connection, a closed network) stays till this one knows better, or it would blink at every try.
     */
    silent: boolean;
    /**
     * A refresh is about to read the central data and the feeds, or is reading them: from the launch or the return that starts it,
     * before its first request, till they came or failed. The documents may take minutes more.
     */
    reading: boolean;
    /**
     * How the last refresh ended; null while one runs or before the first. "threw": it ended before it asked anything (a storage
     * error at its start), so `problem` and `closed` are still the run's before and say nothing about it.
     */
    outcome: RefreshOutcome | "threw" | null;
    /** Of any scope: the first start's central fetch and Unterlagen's own refresh count too, `feedsReadAt` says what was read. */
    lastSuccessAt: number | null;
    feedsReadAt: FeedsReadAt;
    /**
     * When a refresh last read every page of this account's ILIAS courses that was due (`coursesRead`). Where that isn't
     * known, when an earlier launch read its dates (`openRuntime`); null: never.
     */
    documentsReadAt: number | null;
    problem: RefreshProblem | null;
    /** Set with the problem "vpn-required", else null. */
    closed: ClosedServices | null;
  };
  /** `notice`: the manifest's `hinweis` ("ILIAS sieht anders aus, ein Fix kommt"), plain text, never on the lock screen. */
  central: { state: "current" | "stale" | "failed" | "paused"; checkedAt: number | null; notice: string | null };
  /**
   * "off": the student's switch; else what iOS answered. "undetermined" (iOS hasn't asked yet) shows the switch off, a tap asks;
   * "unknown" (iOS hasn't answered since the launch) claims neither.
   */
  notifications: "on" | "off" | "undetermined" | "denied" | "unknown";
  /** The last 20 finished refreshes, newest first. */
  refreshRuns: readonly RefreshRun[];
}

/**
 * How a new Uni-Login ended: `incomplete` sent nothing (a field was empty); `consent` and `mfa` need the browser; `down` means
 * ILIAS or the IdP answered with an error, `offline` that no answer came, `vpn-required` that ILIAS didn't answer while the
 * university's website did (outside the university network without eduVPN).
 */
export type LoginOutcome =
  | "verified"
  | "rejected"
  | "incomplete"
  | "unclear"
  | "consent"
  | "mfa"
  | "down"
  | "offline"
  | "vpn-required"
  | "demo";

/** Whether the university answers from here: `outside` its network without eduVPN, or `offline`. */
export type UniReach = "open" | "outside" | "offline";

/** The student's degrees as Alma has them, matched to the app's catalogs; `failed`: they choose by hand. */
export type DegreeReading =
  | { kind: "read"; degrees: readonly DegreeMatch[] }
  | { kind: "failed"; problem: RefreshProblem };

export interface AccountActions {
  /** Asks ILIAS once, without login data; the first start's sign-in page calls it, never the app on its own. */
  uniReach(): Promise<UniReach>;
  /**
   * Verifies against the IdP before storing (Keychain, this device only); user name `demo` enters demo mode. `degreesFirst`: the
   * first start waits for `readDegrees`, which an accepted login then starts ahead of everything else in Alma.
   */
  saveUniLogin(userName: string, password: string, degreesFirst?: boolean): Promise<LoginOutcome>;
  /** The stored login's degrees: joins the read a sign-in started, or starts one after a restart or a failed one. */
  readDegrees(): Promise<DegreeReading>;
  /** In demo mode this leaves the demo, back to the first start. */
  removeUniLogin(): Promise<void>;
  /** Pull-to-refresh and the "Aktualisieren" button; resolves when done with the outcome of the refresh it started or joined. */
  refresh(scope?: "all" | "documents" | "central"): Promise<RefreshOutcome>;
}
