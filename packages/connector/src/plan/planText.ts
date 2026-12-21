/**
 * What the connector writes for agents about the Lernplan they may change, in English: the tool and field descriptions of
 * `update_study_plan` and of the `study_plan` that plan links get, the errors with their recovery step, and the follow-ups.
 * Descriptions name the German words students use (abhaken, Anteil), so tool search finds them.
 */

export const PLAN_TOOL_TEXT = {
  update_study_plan: {
    title: "Update the Lernplan",
    description:
      "Ticks or unticks chapters as understood (abhaken) in the student's Lernplan, or sets the share (Anteil). Only when the " +
      "student asks. Ids from study_plan with module. The app applies it on its next sync, shown with undo.",
  },
  study_plan: {
    title: "Study plan and flashcards",
    description:
      "Lernplan: what to study today, chapters understood and left per module, ahead or behind, the share (Anteil), and flashcards " +
      "(Karteikarten) per deck: due today, cards learnt, ratings, recall, leeches. With module: every chapter with its id and tick, " +
      "for update_study_plan.",
  },
} as const;

export const PLAN_FIELD_TEXT = {
  studyPlanModule:
    "Module code or part of its name (B110, Statistik); several comma-separated. Adds their chapter_list.",
  module: "One module's code or name. Required with ids.",
  understood: "Chapter ids to tick, comma-separated: 3, 3/3.2.",
  notUnderstood: "Ids to untick. At most 200 in all.",
  share: "All understood after this share of the time to the exam (60: earliest).",
} as const;

/** Why an id isn't one of the module's rows, as the answer names it. */
export type ChapterProblem =
  | { id: string; kind: "unknown" }
  | { id: string; kind: "ambiguous"; ids: readonly string[] }
  | { id: string; kind: "left-out" };

/** How many of the ids that fit no one row `unknownChapters` names, and the rows it lists of an ambiguous one; the rest it counts. */
export const PROBLEMS_SHOWN = 5;

const more = (count: number) => (count > 0 ? ` and ${count} more` : "");
const quoted = (problems: readonly ChapterProblem[]) =>
  problems.map((problem) => JSON.stringify(problem.id)).join(", ");

/** The parts of the message: ids no row has, each id several rows have with those rows, ids perhaps among those left out. */
function problemParts(module: string, problems: readonly ChapterProblem[]): string[] {
  const shown = problems.slice(0, PROBLEMS_SHOWN);
  const unknown = shown.filter((problem) => problem.kind === "unknown");
  const leftOut = shown.filter((problem) => problem.kind === "left-out");
  return [
    ...(unknown.length ? [`Not in ${module}'s chapter list: ${quoted(unknown)}`] : []),
    ...shown.flatMap((problem) =>
      problem.kind === "ambiguous"
        ? [
            `${JSON.stringify(problem.id)} fits several rows: ${problem.ids.slice(0, PROBLEMS_SHOWN).join(", ")}${more(problem.ids.length - PROBLEMS_SHOWN)}; use one of their ids`,
          ]
        : [],
    ),
    ...(leftOut.length ? [`Perhaps sub-chapters the upload leaves out: ${quoted(leftOut)}`] : []),
    ...(problems.length > shown.length ? [`${problems.length - shown.length} more ids fit no one row`] : []),
  ];
}

export const PLAN_ERRORS = {
  nothingToChange: { message: "Nothing to change.", hint: "Set understood or not_understood (with module), or share." },
  moduleForIds: {
    message: "module is required with understood or not_understood.",
    hint: "Call again with module set to one module's code, such as E101.",
  },
  moduleWithoutIds: {
    message: "module goes only with understood or not_understood; the share is the whole Lernplan's.",
    hint: "Leave module out to change the share, or name the chapters to tick.",
  },
  oneModule: (count: number) => ({
    message: `One module per call; module names ${count}.`,
    hint: "Call once per module.",
  }),
  severalModules: (asked: string, codes: readonly string[]) => ({
    message: `${JSON.stringify(asked)} matches several modules: ${codes.join(", ")}.`,
    hint: "Call again with one of these codes.",
  }),
  tooManyIds: (count: number, max: number) => ({
    message: `understood and not_understood name ${count} ids; at most ${max}.`,
    hint: "Split them into several calls.",
  }),
  idInBoth: (id: string) => ({
    message: `${JSON.stringify(id)} is in both understood and not_understood.`,
    hint: "Name each chapter in one of them.",
  }),
  badChapterId: (name: string, token: string) => ({
    message: `${name}: ${JSON.stringify(token)} is not a chapter id.`,
    hint: "Use the ids study_plan lists with module set (3, 3/3.2), separated by commas.",
  }),
  notPlanned: (code: string) => ({
    message: `${code} has no Lernplan in the app.`,
    hint: "study_plan lists the modules with one; the student can set one up in Studium Autopilot (Lernen).",
  }),
  noChapterRows: (code: string) => ({
    message: `The app hasn't uploaded ${code}'s chapters.`,
    hint: "Nothing was changed. Ask the student to open Studium Autopilot (and update it); it uploads them within a minute.",
  }),
  chaptersLeftOut: (code: string) => ({
    message: `${code}'s chapters didn't fit in the app's upload, so they can't be ticked here; the next upload leaves them out too.`,
    hint: `Nothing was changed. The student ticks them in Studium Autopilot (Lernen). The share ("Alles verstanden nach") still works here, without module.`,
  }),
  unknownChapters: (module: string, problems: readonly ChapterProblem[], suggestions: readonly string[]) => ({
    message: `${problemParts(module, problems).join(". ")}. Nothing was changed.`,
    hint: `${suggestions.length ? `Did you mean ${suggestions.join(", ")}? ` : ""}Take ids from study_plan with module=${module}, then call again.`,
  }),
  changesWaiting: (waiting: number) => ({
    message: `${waiting === 1 ? "A change" : `${waiting} changes`} from assistants already ${waiting === 1 ? "waits" : "wait"} for the student's app, as much as can wait.`,
    hint: "The app hasn't picked up earlier changes: ask the student to open Studium Autopilot (Lernen), then call again.",
  }),
  plansToday: (max: number, seconds: number) => ({
    message: `This student's Lernplan got ${max} changes from assistants today.`,
    hint: `Call again after midnight in Berlin, in ${seconds} seconds.`,
  }),
  planBusy: {
    message:
      "The changes waiting for the student's app changed while this one was being written, so it was not written.",
    hint: "Call again in a second.",
  },
  planTooLarge: (bytes: number, max: number) => ({
    message: `Sealed, the change takes ${bytes} bytes; at most ${max}.`,
    hint: "Name fewer chapters per call, or tick a chapter as a whole instead of each sub-chapter.",
  }),
} as const;

export const PLAN_NEXT = {
  queued:
    "The app applies this the next time it reaches the server (when the student opens Lernen, or in the background within a few " +
    "hours) and shows them what changed, with undo; a chapter they change themselves after now keeps their choice. If this " +
    "connection is new, they confirm it first. study_plan shows it after the app's next upload (as_of.uploaded later than now).",
  chapters: "Call study_plan with module=… for a module's chapters and their ids, which update_study_plan takes.",
  chaptersRest: (modules: readonly string[]) =>
    `More chapters than fit in one answer: call study_plan with module=${modules.join(",")} for the rest.`,
  chaptersLeftOut: (modules: readonly string[]) =>
    `${modules.join(", ")}: chapters_left_out, the chapters didn't fit in the app's upload, so update_study_plan can't tick them; the ` +
    `student ticks them in Studium Autopilot (Lernen). The share ("Alles verstanden nach") still works.`,
} as const;
