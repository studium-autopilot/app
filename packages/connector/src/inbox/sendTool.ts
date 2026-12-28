/**
 * `send_flashcards`: an agent sends one deck to the student's app, which adds it as a new deck on its own (an app below consent 4
 * shows it for the student to take, as a new deck, or discard). The text is parsed here with core's `readSentDeck`, and only a deck that loses no line is queued; the answer names the
 * lines that would be lost, and those read into a card with a remark. The inbox stores the parsed notes sealed under K, so the
 * app imports exactly what the agent was told; the payload passes the app's own reader (`readDeckPayload`) before it is sealed, so
 * nothing is queued that the app would refuse. The tool never opens the snapshot: what it answers is the agent's own text and
 * counts (docs/connector.md).
 */
import { CARD_TEXT_CAPS, readSentDeck, SENT_DECK_CAPS, toBerlin, type CardTextCaps } from "@studium-autopilot/core";
import { CARD_FIELD_TEXT, CARD_TOOL_TEXT } from "../cards/cardText";
import { instant } from "../format";
import { PLAN_WRITES_PER_DAY } from "../plan/planStore";
import { PLAN_ERRORS } from "../plan/planText";
import { cleanJson } from "../sanitize";
import type { DeckSend } from "../store";
import { ERRORS, FIELD_TEXT, NEXT, TOOL_TEXT } from "../text";
import type { Params } from "../tools/params";
import { toolError, type LineReport, type ToolOutcome } from "../tools/result";
import { A, O, output, S } from "../tools/rows";
import type { ToolDefinition } from "../tools/types";
import { deckPayload, readDeckPayload } from "./deckPayload";
import { DECKS_PER_DAY } from "./deckStore";
import { lineReports, textRefusal, titleOf } from "./deckText";

/** What a link's app takes of new decks: how long a text, and whether several wait side by side (`queuedDecks.ts`). */
interface Way {
  caps: CardTextCaps;
  queued: boolean;
}

function answer(sent: DeckSend, deck: Record<string, unknown>, lines: LineReport[], queued: boolean): ToolOutcome {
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
    case "full":
      return { ok: false, error: toolError("changes_waiting", PLAN_ERRORS.changesWaiting(sent.waiting)) };
    case "limited": {
      const text = queued
        ? PLAN_ERRORS.plansToday(PLAN_WRITES_PER_DAY, sent.retryAfter)
        : ERRORS.decksToday(DECKS_PER_DAY, sent.retryAfter);
      return { ok: false, error: toolError("rate_limited", text, { retry_after: sent.retryAfter }) };
    }
    case "busy":
      return { ok: false, error: toolError("rate_limited", ERRORS.deckBusy, { retry_after: 1 }) };
    case "tooLarge":
      return { ok: false, error: toolError("invalid_argument", ERRORS.deckTooLarge(sent.bytes, sent.max)) };
    case "ended":
      return { ok: false, error: toolError("not_available", ERRORS.connectionEnded) };
  }
}

const cardsParam = (caps: CardTextCaps, description: string) =>
  ({ kind: "text", maxBytes: caps.bytes, maxLines: caps.lines, description }) as const;

function sendTool(text: { title: string; description: string }, params: Params, { caps, queued }: Way): ToolDefinition {
  return {
    name: "send_flashcards",
    ...text,
    personal: true,
    sends: true,
    // It adds a new deck (or, in an older app, a proposal the student takes or discards); a second call may queue another.
    hints: { readOnly: false, destructive: false, idempotent: false },
    params,
    outputSchema: output({ status: S, deck: O, lines: A, expires: S, next: S }, ["status", "deck"]),
    async run(args, { inbox }) {
      const named = titleOf(args.text("title"));
      if (!named.ok) return named;
      const { title } = named;
      if (title === "") return { ok: false, error: toolError("invalid_argument", ERRORS.required("title")) };
      const cards = args.text("cards");
      const read = readSentDeck(cards, caps);
      if (read.kind !== "deck") return textRefusal(read, cards);
      const module = args.moduleCode("module");
      // What the app will read: the parser's cleaning (NFC) can make a field longer than the text the caps were checked on.
      const payload = readDeckPayload(deckPayload(title, module, read.notes, read.kept), caps);
      if (payload === null)
        return { ok: false, error: toolError("invalid_argument", ERRORS.deckUnreadable(caps.bytes)) };
      const deck = {
        title,
        ...(module !== null ? { module } : {}),
        notes: read.notes.length,
        cards: read.cards,
        chapters: payload.chapters.length,
      };
      const sent = await inbox.send(payload, !queued && args.flag("replace"));
      return answer(sent, deck, lineReports(cards, read.kept), queued);
    },
  };
}

export const sendFlashcards = sendTool(
  TOOL_TEXT.send_flashcards,
  {
    title: { kind: "text", description: FIELD_TEXT.deckTitle },
    cards: cardsParam(SENT_DECK_CAPS, FIELD_TEXT.deckCards),
    module: { kind: "moduleCode", description: FIELD_TEXT.deckModule },
    replace: { kind: "boolean", description: FIELD_TEXT.deckReplace },
  },
  { caps: SENT_DECK_CAPS, queued: false },
);

/** For a link whose app takes new decks among its changes: longer ones, and several at once, so nothing is replaced. */
export const sendFlashcardsQueued = sendTool(
  CARD_TOOL_TEXT.send_flashcards,
  {
    title: { kind: "text", description: FIELD_TEXT.deckTitle },
    cards: cardsParam(CARD_TEXT_CAPS, CARD_FIELD_TEXT.sentCards),
    module: { kind: "moduleCode", description: FIELD_TEXT.deckModule },
  },
  { caps: CARD_TEXT_CAPS, queued: true },
);
