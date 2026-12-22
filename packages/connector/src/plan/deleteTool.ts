/**
 * `delete_flashcards`: an assistant names decks for the student's app to delete, with their cards, as a Lernplan change that names
 * decks (`planChange.ts`, `deleteDecks`). It opens the snapshot to check what it writes: every id must be one of the snapshot's
 * decks, so the app is never sent an id the assistant made up, and the answer names each deck as the student knows it. Anything
 * it can't check stores nothing. The app deletes them as the student's own Löschen does (a tombstone each; the cards' history
 * stays) and shows them with Rückgängig (docs/connector.md › Inbox › plan).
 */
import { MAX_DECK_IDS, isAgentDeckId, isStoredModuleCode, truncate, type AgentDeck } from "@studium-autopilot/core";
import { instant } from "../format";
import { cleanAgentText } from "../sanitize";
import type { PlanWrite, SnapshotRecord } from "../store";
import { ERRORS } from "../text";
import { toolError, type ToolOutcome } from "../tools/result";
import { A, compact, I, O, output, personal, S } from "../tools/rows";
import type { ToolDefinition } from "../tools/types";
import { DELETE_ERRORS, DELETE_FIELD_TEXT, DELETE_NEXT, DELETE_TOOL_TEXT, type ListedDeck } from "./deleteText";
import { readPlanChange } from "./planChange";
import { PLAN_WRITES_PER_DAY } from "./planStore";
import { PLAN_ERRORS } from "./planText";

const invalid = (text: { message: string; hint: string }): ToolOutcome => ({
  ok: false,
  error: toolError("invalid_argument", text),
});

/**
 * A deck's name as an answer echoes it: the student's own text has no cap, the answer has (`MAX_RESULT_BYTES`). Cut after cleaning,
 * which can lengthen it (NFKC turns one character into up to 18), so the cleaning the answer gets again changes nothing.
 */
const NAME_CHARS = 120;
/**
 * Cut first to a bound well past what the answer shows, so cleaning (whose markup patterns can rescan the rest of a text at each
 * `<`) costs no more for a name of any length; a name within it cleans exactly as before.
 */
const CLEANED_CHARS = 4 * NAME_CHARS;
const nameOf = (deck: AgentDeck) => truncate(cleanAgentText(truncate(deck.name, CLEANED_CHARS)), NAME_CHARS);

/**
 * A deck's module as a stored code, checked again after cleaning so NFKC expansion inside `cleanAgentText` cannot grow a 40-char
 * input past the stored-code bound and push a 20-deck answer over `MAX_RESULT_BYTES`.
 */
function moduleOf(deck: AgentDeck): string | undefined {
  if (deck.module === undefined || !isStoredModuleCode(deck.module)) return undefined;
  const cleaned = cleanAgentText(deck.module);
  return isStoredModuleCode(cleaned) ? cleaned : undefined;
}

/** The deck as the answer names it: its name, module and cards, so the agent can tell the student what goes. */
function deckRow(id: string, deck: AgentDeck) {
  const cards = deck.stats ? Object.values(deck.stats.cards).reduce((sum, count) => sum + count, 0) : undefined;
  // A module only as a stored code: the snapshot's reader takes any text there, a newer build may know other forms, and the answer stays small.
  return compact({
    id,
    name: nameOf(deck),
    module: moduleOf(deck),
    cards,
  });
}

function answer(
  written: PlanWrite,
  record: SnapshotRecord,
  now: number,
  decks: readonly Record<string, unknown>[],
): ToolOutcome {
  switch (written.kind) {
    case "queued":
    case "unchanged": {
      const value = {
        status: written.kind,
        decks,
        waiting: written.waiting,
        expires: instant(written.expiresAt),
        next: DELETE_NEXT.queued,
      };
      return { ok: true, value: personal(record, now, value) };
    }
    case "full":
      return { ok: false, error: toolError("changes_waiting", PLAN_ERRORS.changesWaiting(written.waiting)) };
    case "limited":
      return {
        ok: false,
        error: toolError("rate_limited", PLAN_ERRORS.plansToday(PLAN_WRITES_PER_DAY, written.retryAfter), {
          retry_after: written.retryAfter,
        }),
      };
    case "busy":
      return { ok: false, error: toolError("rate_limited", PLAN_ERRORS.planBusy, { retry_after: 1 }) };
    case "tooLarge":
      return invalid(DELETE_ERRORS.tooManyDecks(decks.length, MAX_DECK_IDS));
    case "ended":
      return { ok: false, error: toolError("not_available", ERRORS.connectionEnded) };
  }
}

export const deleteFlashcards: ToolDefinition = {
  name: "delete_flashcards",
  ...DELETE_TOOL_TEXT.delete_flashcards,
  personal: true,
  plans: true,
  // It deletes the student's decks, so clients may ask first; the same call again writes nothing (`unchanged`).
  hints: { readOnly: false, destructive: true, idempotent: true },
  params: {
    decks: { kind: "deckIds", description: DELETE_FIELD_TEXT.decks },
  },
  // The fields an agent acts on; `decks` and `expires` echo what goes.
  outputSchema: output({ as_of: O, status: S, decks: A, waiting: I, next: S }, ["as_of", "status"]),
  async run(args, { record, plan, clock }) {
    const ids = args.deckIds("decks");
    if (!ids.length) return invalid(DELETE_ERRORS.required);
    if (ids.length > MAX_DECK_IDS) return invalid(DELETE_ERRORS.tooManyDecks(ids.length, MAX_DECK_IDS));
    const all = record.snapshot.cards?.decks ?? [];
    if (!all.length) return { ok: false, error: toolError("not_available", DELETE_ERRORS.noDecks) };
    const known = new Map(
      all.flatMap((deck): [string, AgentDeck][] =>
        deck.id !== undefined && isAgentDeckId(deck.id) ? [[deck.id, deck]] : [],
      ),
    );
    if (!known.size) return { ok: false, error: toolError("not_available", DELETE_ERRORS.noDeckIds) };
    const unknown = ids.filter((id) => !known.has(id));
    if (unknown.length) {
      const listed: ListedDeck[] = [...known].map(([id, deck]) => ({ id, name: nameOf(deck) }));
      return { ok: false, error: toolError("unknown_deck", DELETE_ERRORS.unknownDecks(unknown, listed)) };
    }
    const change = readPlanChange({ v: 1, deleteDecks: ids });
    // The checks above make every change the reader takes; a refusal here is a bug, not the agent's.
    if (change === null) return { ok: false, error: toolError("internal", ERRORS.internal) };
    const decks = ids.map((id) => deckRow(id, known.get(id) as AgentDeck));
    return answer(await plan.write(change), record, clock.now(), decks);
  },
};
