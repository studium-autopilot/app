/** Connector tool error codes and assistant-facing error messages. */
export type ErrorCode =
  | "invalid_argument"
  | "unknown_module"
  | "no_data_yet"
  | "not_available"
  | "rate_limited"
  | "upstream_unavailable"
  | "internal"
  /** `send_flashcards`: a deck already waits in the app. */
  | "deck_waiting"
  /** `update_study_plan`: an id that isn't one of the module's chapters; nothing is stored. */
  | "unknown_chapter"
  /** `update_study_plan`: the changes waiting for the app are at their caps. */
  | "changes_waiting"
  /** The tools that name decks: an id that isn't one of the uploaded decks; nothing is stored. */
  | "unknown_deck"
  /** `update_flashcards`: an id that isn't a note of the deck; nothing is stored. */
  | "unknown_note";

export const ERRORS = {
  unknownArguments: (names: readonly string[], accepted: readonly string[]) => ({
    message: `Unknown argument${names.length === 1 ? "" : "s"} ${names.map((name) => JSON.stringify(name)).join(", ")}.`,
    hint: `Accepted arguments: ${accepted.join(", ") || "none"}.`,
  }),
  argumentsNotObject: (accepted: readonly string[]) => ({
    message: "Arguments must be an object.",
    hint: `Accepted arguments: ${accepted.join(", ") || "none"}.`,
  }),
  wrongType: (name: string, expected: string) => ({
    message: `${name} must be ${expected}.`,
    hint: `Send ${name} as ${expected}, or leave it out.`,
  }),
  badDay: (name: string, value: string) => ({
    message: `${name} ${JSON.stringify(value)} is not a date.`,
    hint: `Use YYYY-MM-DD (e.g. 2026-11-17), today or tomorrow.`,
  }),
  badChoice: (name: string, value: string, choices: readonly string[]) => ({
    message: `${name} ${JSON.stringify(value)} is not one of the choices.`,
    hint: `Use one of: ${choices.join(", ")}.`,
  }),
  moduleRequired: {
    message: "module is required.",
    hint: "Call again with module set to a code such as B110, or several comma-separated.",
  },
  centralDown: {
    message: "The central data can't be fetched right now.",
    hint: "Try again in a few minutes.",
  },
  unknownTool: (name: string, tools: readonly string[]) => ({
    message: `There is no tool ${JSON.stringify(name)}.`,
    hint: `Tools: ${tools.join(", ")}.`,
  }),
  unknownModule: (asked: string, suggestions: readonly string[]) => ({
    message: `No module ${JSON.stringify(asked)} in the student's catalog.`,
    hint: suggestions.length
      ? `Did you mean ${suggestions.join(", ")}? Call again with one of these codes, or leave module out.`
      : "Call again with a module code such as B110, or leave module out.",
  }),
  noDataYet: {
    message: "The student connected Studium Autopilot but the app has not uploaded data yet.",
    hint: "Ask the student to open Studium Autopilot once; it uploads within a minute.",
  },
  unreadable: {
    message: "The uploaded data can't be read by this server.",
    hint: "Ask the student to update Studium Autopilot and open it once; it uploads again.",
  },
  noUniLogin: (what: string) => ({
    message: `The app has no university login, so it has no ${what}.`,
    hint: "The student can sign in to the university in Studium Autopilot (Einstellungen › Uni-Login).",
  }),
  omitted: (what: string, where: string) => ({
    message: `The uploaded data leaves out the student's ${what}, so it can't tell whether there are any.`,
    hint: `Don't say there are none: the student sees them in the Studium Autopilot app (${where}).`,
  }),
  noPlan: {
    message: "The app has no study plan and no flashcards yet.",
    hint: "The student can set up a plan for a module in Studium Autopilot (Lernen).",
  },
  canteenClosed: (name: string, others: readonly string[]) => ({
    message: `${name} is closed until further notice.`,
    hint: `Other canteens: ${others.join(", ")}.`,
  }),
  canteenClosedOn: (name: string, day: string, closure: string | null, next: string | null) => ({
    message: `${name} is closed on ${day}${closure ? ` (closed ${closure})` : ""}.`,
    hint: next ? `It opens again on ${next}. Every canteen has its own days.` : "Every canteen has its own days.",
  }),
  /** Its opening hours couldn't be read: the weekday is known to be closed, a holiday closure after it isn't. */
  canteenClosedWeekday: (name: string, day: string, next: string | null) => ({
    message: `${name} is closed on ${day}.`,
    hint:
      `${next ? `Its usual next day is ${next}, but its` : "Its"} opening hours couldn't be read: ` +
      "say it may be closed longer, for example over holidays.",
  }),
  noMeals: (name: string, day: string, covered: string | null) => ({
    message: `No meals published for ${day} at ${name}.`,
    hint: covered ? `The plan covers ${covered}.` : "The Studierendenwerk has published no plan for it.",
  }),
  mensaDown: {
    message: "The Studierendenwerk's meal plan can't be fetched right now.",
    hint: "Try again in a few minutes; the Studierendenwerk's site may be down.",
  },
  mensaBusy: {
    message: "Another canteen's meal plan is being fetched right now.",
    hint: "Try again in a few seconds, one canteen at a time.",
  },
  rateLimited: (seconds: number) => ({
    message: "Too many requests from this connection.",
    hint: `Wait ${seconds} seconds, then try again.`,
  }),
  required: (name: string) => ({ message: `${name} is required.`, hint: `Call again with ${name} set.` }),
  tooLong: (name: string, cap: string, actual: string) => ({
    message: `${name} has ${actual}; at most ${cap}.`,
    hint: `Shorten ${name}, or split the deck and send one part now.`,
  }),
  notModuleCode: (name: string, value: string) => ({
    message: `${name} ${JSON.stringify(value)} is not a module code.`,
    hint: "Use a code such as B110 (study_progress lists the student's), or leave module out.",
  }),
  linesLost: (count: number) => ({
    message: `${count === 1 ? "1 line" : `${count} lines`} would be lost, so the deck was not sent.`,
    hint: "Fix the lines listed (one card per line: Frage :: Antwort; a blank line between blocks), then send the whole deck again.",
  }),
  noCards: { message: "The text has no card.", hint: "Write one card per line: Frage :: Antwort." },
  tooManyCards: (cards: number, max: number) => ({
    message: `The text makes ${cards} cards; at most ${max}.`,
    hint: "Split the deck and send one part now.",
  }),
  deckTooLarge: (bytes: number, max: number) => ({
    message: `Sealed, the deck takes ${bytes} bytes; at most ${max}.`,
    hint: "Send fewer or shorter cards, or split the deck and send one part now.",
  }),
  deckWaitingOwn: (title: string, sentAt: string) => ({
    message: `Your deck ${JSON.stringify(title)}, sent ${sentAt}, still waits in the student's app.`,
    hint:
      "Call again with replace=true to put this one in its place. It goes once the student's app is next online (an older version of " +
      "the app waits for Übernehmen under Studium Autopilot › Karteikarten). If this connection is new, they confirm it first.",
  }),
  // The app shows a deck only from a connection the student confirmed; whether this one is says something about another
  // connection, so the hint covers both.
  deckWaitingOther: {
    message: "A deck from another connection waits in the student's app.",
    hint:
      "It goes once the student's app is next online (an older version of the app waits for Übernehmen or Verwerfen under Studium " +
      "Autopilot › Karteikarten); then send again. If it doesn't go, it came from a connection the student hasn't confirmed yet: the " +
      'app asks about it as "Neue Verbindung"; confirming brings the deck in, ending the connection deletes it.',
  },
  decksToday: (max: number, seconds: number) => ({
    message: `This student's app got ${max} decks today.`,
    hint: `Send again after midnight in Berlin, in ${seconds} seconds.`,
  }),
  deckBusy: {
    message: "The student's decks changed while this one was being sent, so it was not sent.",
    hint: "Send it again in a second.",
  },
  deckUnreadable: (max: number) => ({
    message: `Once its text is normalised (NFC), a card side or heading is longer than the app takes: at most ${max} UTF-16 code units each.`,
    hint: "Shorten the longest cards, or split them, then send the deck again.",
  }),
  connectionEnded: {
    message: "The student ended this connection in the app.",
    hint: "Nothing was sent; the student can connect again in Studium Autopilot.",
  },
  internal: {
    message: "Something went wrong in the server.",
    hint: "Try again; if it keeps failing, tell the student.",
  },
} as const;
