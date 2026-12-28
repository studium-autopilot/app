/** What the tools that take card text say of it, the same for a new deck and for cards of one the student has. */
import {
  cleanLine,
  truncate,
  type KeptLineCode,
  type LostLineCode,
  type ReportedLine,
  type SentDeckCap,
} from "@studium-autopilot/core";
import { DECK_LINES, ERRORS } from "../text";
import { toolError, type LineReport, type ToolError } from "../tools/result";
import { MAX_DECK_TITLE } from "./deckPayload";

/** Lines an answer names at most, each with an excerpt of this many characters. */
const MAX_LINES = 20;
const EXCERPT = 80;

/** The lines, in the text's order, each with what became of it. */
export function lineReports(text: string, lines: readonly ReportedLine<LostLineCode | KeptLineCode>[]): LineReport[] {
  const sent = text.split(/\r\n?|\n/);
  return [...lines]
    .sort((a, b) => a.line - b.line)
    .slice(0, MAX_LINES)
    .map(({ line, code }) => ({
      line,
      problem: DECK_LINES[code],
      text: truncate(cleanLine(sent[line - 1] ?? ""), EXCERPT),
    }));
}

type Refused = { ok: false; error: ToolError };

/** Why a card text makes no cards: over a cap, lines lost, or none in it. */
export function textRefusal(
  read:
    | { kind: "overCap"; cap: SentDeckCap; max: number; actual: number }
    | { kind: "linesLost"; lost: readonly ReportedLine<LostLineCode>[] }
    | { kind: "empty" },
  text: string,
): Refused {
  const refuse = (words: { message: string; hint: string }, lines?: LineReport[]): Refused => ({
    ok: false,
    error: toolError("invalid_argument", words, lines ? { lines } : {}),
  });
  if (read.kind === "empty") return refuse(ERRORS.noCards);
  if (read.kind === "linesLost") return refuse(ERRORS.linesLost(read.lost.length), lineReports(text, read.lost));
  return refuse(
    read.cap === "cards"
      ? ERRORS.tooManyCards(read.actual, read.max)
      : ERRORS.tooLong("cards", `${read.max} ${read.cap}`, `${read.actual} ${read.cap}`),
  );
}

/** A deck's name cleaned ("" when nothing is left of it), or why it can't be one. */
export function titleOf(text: string): { ok: true; title: string } | Refused {
  const title = cleanLine(text);
  const length = [...title].length;
  return length > MAX_DECK_TITLE
    ? {
        ok: false,
        error: toolError(
          "invalid_argument",
          ERRORS.tooLong("title", `${MAX_DECK_TITLE} characters`, `${length} characters`),
        ),
      }
    : { ok: true, title };
}
