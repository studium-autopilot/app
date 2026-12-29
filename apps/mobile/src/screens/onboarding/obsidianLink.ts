import {
  bundledCatalog,
  compareSemesters,
  nextSemester,
  parseDecimalGrade,
  parseSemesterName,
  PROGRAMMES,
  semesterOfDate,
  type IsoDate,
  type ProgrammeId,
  type SemesterName,
  type TrackChoice,
} from "@studium-autopilot/core";

/**
 * "Angaben übernehmen" in the Obsidian template's Einrichtung opens the app with the answers the student gave there:
 * `studiumautopilot://einrichtung?von=obsidian&v=1&studiengang=ecoba-po2023&beginn=WS%202025%2F26&variante=economics&vorname=Kim&zielnote=1%2C7`.
 * Everything after `v` is optional. An optional `kennung` (a user name) still fills in the Benutzername, but the plugin sends
 * none: any app or website can trigger its action, so no user name goes out. The link is anyone's to craft, so each answer is checked on its own and an invalid one is
 * dropped without the others; the first start asks it as usual. It never carries a password.
 */
export interface ObsidianAnswers {
  programme?: ProgrammeId;
  studyStart?: SemesterName;
  track?: TrackChoice;
  firstName?: string;
  /** The Zielnote as a number (1,7 → 1.7), within the programme's grades. */
  targetGrade?: number;
  /** The university user name, only to fill in the login's Benutzername. */
  userName?: string;
}

export type ObsidianLink =
  /** Not a link from Obsidian: the first start as it is. */
  | { kind: "none" }
  /** From Obsidian, but a version of the link this app doesn't know: its answers are ignored. */
  | { kind: "unsupported"; version: string | null }
  | { kind: "answers"; answers: ObsidianAnswers };

/** The query as expo-router hands it over: a value per name, a list when the name came more than once. */
export type LinkParams = Readonly<Record<string, string | readonly string[] | undefined>>;

/** The one version of the link's contract (`v=1`). */
const VERSION = "1";
/** Long enough for any first name, short enough that a crafted one can't fill Heute's greeting. */
const FIRST_NAME_MAX = 40;
/** A university user name as ILIAS takes it ("zxabc01"); anything else is no user name. */
const USER_NAME = /^[A-Za-z0-9._-]{2,32}$/;
/** No study starts before this year: a typo, not a student. */
const EARLIEST_START_YEAR = 2000;

/** The link's parameters that the first start reads; the rest is ignored. */
export const LINK_PARAMS = ["von", "v", "studiengang", "beginn", "variante", "vorname", "zielnote", "kennung"] as const;

/**
 * "Von Obsidian umsteigen" on the welcome: the plugin's action (`zur-app.js`, `angaben-zur-app`) that answers at once with the
 * link above, so the student never has to remember to go back to Obsidian after installing the app.
 */
export const OBSIDIAN_PULL_URL = "obsidian://studium-autopilot?aktion=angaben-zur-app";

/** A name's single value; none when missing or given more than once (which no link of the plugin does). */
function single(params: LinkParams, name: (typeof LINK_PARAMS)[number]): string | null {
  const value = params[name];
  return typeof value === "string" ? value : null;
}

/** The answers of a link from Obsidian, each checked against what the app knows; `today` bounds the study start. */
export function readObsidianLink(params: LinkParams, today: IsoDate): ObsidianLink {
  if (single(params, "von") !== "obsidian") return { kind: "none" };
  const version = single(params, "v");
  if (version !== VERSION) return { kind: "unsupported", version };
  const programme = programmeAnswer(single(params, "studiengang"));
  const catalog = bundledCatalog(programme ?? undefined);
  const studyStart = studyStartAnswer(single(params, "beginn"), today);
  const track = programme ? trackAnswer(single(params, "variante"), catalog.tracks) : null;
  const firstName = firstNameAnswer(single(params, "vorname"));
  const grade = parseDecimalGrade(single(params, "zielnote") ?? "", catalog.grades);
  const userName = single(params, "kennung")?.trim() ?? "";
  return {
    kind: "answers",
    answers: {
      ...(programme ? { programme } : {}),
      ...(studyStart ? { studyStart } : {}),
      ...(track ? { track } : {}),
      ...(firstName ? { firstName } : {}),
      ...(grade.kind === "grade" ? { targetGrade: grade.value } : {}),
      ...(USER_NAME.test(userName) ? { userName } : {}),
    },
  };
}

function programmeAnswer(value: string | null): ProgrammeId | null {
  return PROGRAMMES.find((p) => p.id === value)?.id ?? null;
}

/** A semester as the university names it, not after the coming one (the latest the Studienbeginn step offers). */
function studyStartAnswer(value: string | null, today: IsoDate): SemesterName | null {
  const name = value?.trim() ?? "";
  const id = parseSemesterName(name);
  if (!id || id.year < EARLIEST_START_YEAR) return null;
  return compareSemesters(name, nextSemester(semesterOfDate(today), 1)) <= 0 ? name : null;
}

/** One of the programme's Varianten, or "noch offen"; a programme with one Variante takes only that one. */
function trackAnswer(value: string | null, tracks: readonly { id: string }[]): TrackChoice | null {
  if (value === null) return null;
  if (tracks.some((t) => t.id === value)) return value;
  return value === "open" && tracks.length > 1 ? "open" : null;
}

/** Trimmed, without control characters and runs of spaces, at most `FIRST_NAME_MAX` characters (whole code points). */
const CONTROL_CHARS =
  // eslint-disable-next-line no-control-regex -- control characters are what this removes
  /[\u0000-\u001f\u007f-\u009f]/g;

function firstNameAnswer(value: string | null): string | null {
  const clean = (value ?? "").replace(CONTROL_CHARS, " ").replace(/\s+/g, " ").trim();
  return clean ? Array.from(clean).slice(0, FIRST_NAME_MAX).join("").trim() : null;
}
