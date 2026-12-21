/**
 * `send_flashcards`: an agent sends one deck to the student's app, which adds it as a new deck on its own (an app below consent 4
 * shows it for the student to take, as a new deck, or discard). The text is parsed here with core's `readSentDeck`, and only a deck that loses no line is queued; the answer names the
 * lines that would be lost, and those read into a card with a remark. The inbox stores the parsed notes sealed under K, so the
 * app imports exactly what the agent was told; the payload passes the app's own reader (`readDeckPayload`) before it is sealed, so
 * nothing is queued that the app would refuse. The tool never opens the snapshot: what it answers is the agent's own text and
 * counts (docs/connector.md › Inbox).
 */
import {
  cleanLine,
  readSentDeck,
  SENT_DECK_CAPS,
  toBerlin,
  truncate,
  type KeptLineCode,
  type LostLineCode,
  type ReportedLine,
} from "@studium-autopilot/core";
import { instant } from "../format";
import { cleanJson } from "../sanitize";
import { DECK_LINES, ERRORS, FIELD_TEXT, NEXT, TOOL_TEXT } from "../text";
import { toolError, type LineReport, type ToolOutcome } from "../tools/result";
import { A, O, output, S } from "../tools/rows";
import type { ToolDefinition } from "../tools/types";
import type { DeckSend } from "../store";
import { deckPayload, MAX_DECK_TITLE, readDeckPayload } from "./deckPayload";
import { MAX_SEALED_DECK_BYTES } from "./deckBlob";
import { DECKS_PER_DAY } from "./deckStore";

/** Lines an answer names at most, each with an excerpt of this many characters. */
const MAX_LINES = 20;
const EXCERPT = 80;
export const MAX_CARD_TEXT_BYTES = 16_000;
export const MAX_CARD_TEXT_LINES = 400;

function reports(text: string, lines: readonly ReportedLine<LostLineCode | KeptLineCode>[]): LineReport[] {
  const sent = text.split(/\r\n?|\n/);
  return lines.slice(0, MAX_LINES).map(({ line, code }) => ({
    line,
    problem: DECK_LINES[code],
    text: truncate(cleanLine(sent[line - 1] ?? ""), EXCERPT),
  }));
}

function answer(sent: DeckSend, deck: Record<string, unknown>, lines: LineReport[]): ToolOutcome {
  switch (sent.kind) {
    case "queued":
    case "replaced":
    case "unchanged": {
      const expires = toBerlin(sent.expiresAt).date;
      const value = {
        status: sent.kind,
        deck,
        ...(lines.length ? { lines } : {}),
        expires,
        next: NEXT.deckSent(expires),
      };
      return { ok: true, value: cleanJson(value) };
    }
    case "waiting":
      return {
        ok: false,
        error: toolError(
          "deck_waiting",
          sent.own === null ? ERRORS.deckWaitingOther : ERRORS.deckWaitingOwn(sent.own.title, instant(sent.own.sentAt)),
        ),
      };
    case "limited":
      return {
        ok: false,
        error: toolError("rate_limited", ERRORS.decksToday(DECKS_PER_DAY, sent.retryAfter), {
          retry_after: sent.retryAfter,
        }),
      };
    case "busy":
      return { ok: false, error: toolError("rate_limited", ERRORS.deckBusy, { retry_after: 1 }) };
    case "tooLarge":
      return {
        ok: false,
        error: toolError("invalid_argument", ERRORS.deckTooLarge(sent.bytes, MAX_SEALED_DECK_BYTES)),
      };
    case "ended":
      return { ok: false, error: toolError("not_available", ERRORS.connectionEnded) };
  }
}

export const sendFlashcards: ToolDefinition = {
  name: "send_flashcards",
  ...TOOL_TEXT.send_flashcards,
  personal: true,
  sends: true,
  // It adds a new deck (or, in an older app, a proposal the student takes or discards); a second call may queue another.
  hints: { readOnly: false, destructive: false, idempotent: false },
  params: {
    title: { kind: "text", description: FIELD_TEXT.deckTitle },
    cards: {
      kind: "text",
      maxBytes: MAX_CARD_TEXT_BYTES,
      maxLines: MAX_CARD_TEXT_LINES,
      description: FIELD_TEXT.deckCards,
    },
    module: { kind: "moduleCode", description: FIELD_TEXT.deckModule },
    replace: { kind: "boolean", description: FIELD_TEXT.deckReplace },
  },
  outputSchema: output({ status: S, deck: O, lines: A, expires: S, next: S }, ["status", "deck"]),
  async run(args, { inbox }) {
    const title = cleanLine(args.text("title"));
    if (title === "") return { ok: false, error: toolError("invalid_argument", ERRORS.required("title")) };
    const length = [...title].length;
    if (length > MAX_DECK_TITLE)
      return {
        ok: false,
        error: toolError(
          "invalid_argument",
          ERRORS.tooLong("title", `${MAX_DECK_TITLE} characters`, `${length} characters`),
        ),
      };
    const text = args.text("cards");
    const read = readSentDeck(text);
    switch (read.kind) {
      case "overCap":
        return {
          ok: false,
          error: toolError(
            "invalid_argument",
            read.cap === "cards"
              ? ERRORS.tooManyCards(read.actual, read.max)
              : ERRORS.tooLong("cards", `${read.max} ${read.cap}`, `${read.actual} ${read.cap}`),
          ),
        };
      case "linesLost":
        return {
          ok: false,
          error: toolError("invalid_argument", ERRORS.linesLost(read.lost.length), { lines: reports(text, read.lost) }),
        };
      case "empty":
        return { ok: false, error: toolError("invalid_argument", ERRORS.noCards) };
    }
    const module = args.moduleCode("module");
    // What the app will read: the parser's cleaning (NFC) can make a field longer than the text the caps were checked on.
    const payload = readDeckPayload(deckPayload(title, module, read.notes, read.kept));
    if (payload === null)
      return { ok: false, error: toolError("invalid_argument", ERRORS.deckUnreadable(SENT_DECK_CAPS.bytes)) };
    const deck = {
      title,
      ...(module !== null ? { module } : {}),
      notes: read.notes.length,
      cards: read.cards,
      chapters: payload.chapters.length,
    };
    return answer(
      await inbox.send(payload, args.flag("replace")),
      deck,
      reports(
        text,
        [...read.kept].sort((a, b) => a.line - b.line),
      ),
    );
  },
};
