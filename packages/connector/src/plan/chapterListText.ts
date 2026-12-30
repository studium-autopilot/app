/**
 * What the connector writes for agents about making a module's chapter list, in English: the description of `add_chapter_list` and
 * its fields, the errors with their recovery step, and the follow-ups. Descriptions name the German words students use
 * (Lernplan einrichten, Kapitelliste, Gliederung), so tool search finds them.
 */

export const LIST_TOOL_TEXT = {
  add_chapter_list: {
    title: "Add chapters",
    description:
      "Gives a module in study_plan's without_chapters its chapter list (Lernplan einrichten, Gliederung), from the student's " +
      "documents or words. Shown with undo.",
  },
} as const;

export const LIST_FIELD_TEXT = {
  module: "Code. Required.",
  chapters: "One per line: 2 Märkte · 28 S. Sub-chapters indented.",
  understood: "First n understood.",
  source: "Folien 00, S. 4.",
} as const;

const NOTHING = "Nothing was changed.";

export const LIST_ERRORS = {
  module: { message: "module is required.", hint: "Name one of study_plan's without_chapters." },
  unsupported: {
    message: "The student's app doesn't take chapter lists yet.",
    hint:
      `${NOTHING} If the student agreed to it in the app just now, try once more in half an hour: the app tells the server then. ` +
      "Else the student updates Studium Autopilot and opens it once, or types the chapters there (Lernen, Lernplan). " +
      "update_study_plan still ticks chapters of the modules that have some.",
  },
  hasChapters: (code: string) => ({
    message: `${code} has chapters already.`,
    hint: `${NOTHING} Call study_plan with module=${code} for them, and update_study_plan to tick them.`,
  }),
  notMissing: (code: string, missing: readonly string[]) => ({
    message: `${code} isn't one of the modules the Lernplan needs chapters for.`,
    hint: missing.length
      ? `${NOTHING} These need some: ${missing.join(", ")}.`
      : `${NOTHING} Every module with an exam this semester has chapters.`,
  }),
  noChapters: {
    message: "chapters holds no chapter.",
    hint: "Write one chapter per line, such as: 1 Einführung · 24 S.",
  },
  tooMany: (chapters: number, maxChapters: number, maxParts: number) => ({
    message: `chapters reads as ${chapters} chapters; at most ${maxChapters}, each with at most ${maxParts} sub-chapters.`,
    hint: "Indent sub-chapters under their chapter, or keep the main chapters only.",
  }),
  understood: (understood: number, chapters: number) => ({
    message: `understood is ${understood}, but chapters has ${chapters}.`,
    hint: "Count only the chapters listed, from the first one on.",
  }),
} as const;

export const LIST_NEXT = {
  queued:
    "The app adds this list the next time it reaches the server (while the student has Lernen open, or in the background within a " +
    "few hours) and shows it with undo; if the student made one meanwhile, theirs stays. study_plan has the chapters with their " +
    "ids after the app's next upload.",
  missing: (modules: readonly string[]) =>
    `${modules.join(", ")}: no chapters yet, so the Lernplan can't plan them. If the student wants, find the chapters in their ` +
    "documents and call add_chapter_list.",
} as const;
