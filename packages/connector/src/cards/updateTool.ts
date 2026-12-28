/**
 * `update_flashcards`: an assistant adds, rewrites and deletes notes in one deck of the student's, renames it or moves it to a
 * module, as one change for the app to apply (`cardsChange.ts`). The text is read as `send_flashcards` reads a deck, so no line is
 * lost without a word. Every id is checked against the uploaded cards before anything is stored: the app is never sent one the
 * assistant made up, except in a deck too long to look through in one call, where the app's own check decides (`unchecked`).
 */
import {
  CARD_TEXT_CAPS,
  cleanLine,
  MAX_NOTE_IDS,
  readCardEdits,
  truncate,
  type AgentCardsDeck,
  type EditedNote,
} from "@studium-autopilot/core";
import { instant } from "../format";
import { withChapters } from "../inbox/deckPayload";
import { lineReports, textRefusal, titleOf } from "../inbox/deckText";
import { PLAN_WRITES_PER_DAY } from "../plan/planStore";
import { PLAN_ERRORS } from "../plan/planText";
import { cleanAgentText, cleanJson } from "../sanitize";
import type { PlanWrite } from "../store";
import { ERRORS } from "../text";
import { toolError, type Json, type ToolOutcome } from "../tools/result";
import { A, compact, I, O, output, S } from "../tools/rows";
import type { ToolDefinition } from "../tools/types";
import { readCardsChange, type CardsChange } from "./cardsChange";
import { CARD_ERRORS, CARD_FIELD_TEXT, CARD_NEXT, CARD_TOOL_TEXT } from "./cardText";
import type { OpenCardPack } from "./readCardPack";
import { listedDecks } from "./readTool";

/** Segments looked through for the ids at most, each up to 32 KB of JSON to decrypt and inflate: the Worker's 10 ms. */
const SEGMENTS_CHECKED = 6;
/** Opened together, each run one of R2's reads. */
const TOGETHER = 3;
const NAME_CHARS = 120;

const invalid = (text: { message: string; hint: string }): ToolOutcome => ({
  ok: false,
  error: toolError("invalid_argument", text),
});

/** The ids no note of the deck has, and how many a deck past `SEGMENTS_CHECKED` left open; null when a segment can't be read. */
async function strangers(
  pack: OpenCardPack,
  deck: AgentCardsDeck,
  ids: readonly string[],
): Promise<{ unknown: string[]; unchecked: number } | null> {
  const open = new Set(ids);
  for (const id of deck.tooLarge) open.delete(id);
  const last = Math.min(deck.segments, SEGMENTS_CHECKED);
  for (let at = 0; at < last && open.size; at += TOGETHER) {
    const numbers = Array.from({ length: Math.min(TOGETHER, last - at) }, (_, i) => deck.first + at + i);
    const found = await pack.noteIds(numbers);
    if (found === null) return null;
    for (const id of found) open.delete(id);
  }
  return deck.segments > SEGMENTS_CHECKED
    ? { unknown: [], unchecked: open.size }
    : { unknown: [...open], unchecked: 0 };
}

function answer(written: PlanWrite, body: Json): ToolOutcome {
  switch (written.kind) {
    case "queued":
    case "unchanged":
      return {
        ok: true,
        value: cleanJson({
          status: written.kind,
          ...body,
          waiting: written.waiting,
          expires: instant(written.expiresAt),
          next: CARD_NEXT.changed,
        }),
      };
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
      return invalid(CARD_ERRORS.changeTooLarge(written.bytes, written.max));
    case "ended":
      return { ok: false, error: toolError("not_available", ERRORS.connectionEnded) };
  }
}

export const updateFlashcards: ToolDefinition = {
  name: "update_flashcards",
  ...CARD_TOOL_TEXT.update_flashcards,
  personal: true,
  cards: true,
  // It rewrites and deletes the student's cards, so clients may ask first; the same call again writes nothing (`unchanged`).
  hints: { readOnly: false, destructive: true, idempotent: true },
  params: {
    deck: { kind: "deckIds", description: CARD_FIELD_TEXT.deck },
    cards: {
      kind: "text",
      optional: true,
      maxBytes: CARD_TEXT_CAPS.bytes,
      maxLines: CARD_TEXT_CAPS.lines,
      description: CARD_FIELD_TEXT.cards,
    },
    delete: { kind: "noteIds", description: CARD_FIELD_TEXT.remove },
    title: { kind: "text", optional: true, description: CARD_FIELD_TEXT.title },
    module: { kind: "moduleCode", description: CARD_FIELD_TEXT.module },
  },
  outputSchema: output(
    { status: S, deck: O, added: I, rewritten: I, deleted: I, unchecked: I, lines: A, waiting: I, expires: S, next: S },
    ["status", "deck"],
  ),
  async run(args, { pack, plan }) {
    const ids = args.deckIds("deck");
    const [id] = ids;
    if (ids.length !== 1 || id === undefined) return invalid(CARD_ERRORS.oneDeck(ids.length));
    const deck = pack.index.decks.find((one) => one.id === id);
    const leftOut = pack.index.leftOut.find((one) => one.id === id);
    const known = deck ?? leftOut;
    if (!known) {
      const listed = listedDecks(pack);
      return listed.length
        ? { ok: false, error: toolError("unknown_deck", CARD_ERRORS.unknownDecks([id], listed)) }
        : { ok: false, error: toolError("not_available", CARD_ERRORS.noDecks) };
    }
    const title = titleOf(args.text("title"));
    if (!title.ok) return title;
    const module = args.moduleCode("module");
    const remove = args.noteIds("delete");
    if (remove.length > MAX_NOTE_IDS) return invalid(CARD_ERRORS.tooManyNotes(remove.length, MAX_NOTE_IDS));
    const text = args.text("cards");
    const read = text === "" ? null : readCardEdits(text);
    if (read !== null && read.kind !== "deck") return textRefusal(read, text);
    const notes: readonly EditedNote[] = read?.notes ?? [];
    if (!notes.length && !remove.length && title.title === "" && module === null)
      return invalid(CARD_ERRORS.nothingToChange);
    const rewritten = notes.flatMap((note) => (note.id === null ? [] : [note.id]));
    const both = rewritten.find((note) => remove.includes(note));
    if (both !== undefined) return invalid(CARD_ERRORS.inBoth(both));
    const name = truncate(cleanAgentText(known.title), NAME_CHARS);
    const named = [...rewritten, ...remove];
    if (named.length && !deck) return { ok: false, error: toolError("not_available", CARD_ERRORS.leftOut(name)) };
    const checked = deck && named.length ? await strangers(pack, deck, named) : { unknown: [], unchecked: 0 };
    if (checked === null) return { ok: false, error: toolError("not_available", CARD_ERRORS.unreadable) };
    if (checked.unknown.length)
      return { ok: false, error: toolError("unknown_note", CARD_ERRORS.unknownNotes(checked.unknown, name)) };
    const made = withChapters(notes);
    // What the app will read: the parser's cleaning (NFC) can make a field longer than the text the caps were checked on.
    const change = readCardsChange({
      deck: id,
      ...(title.title === "" ? {} : { title: title.title }),
      ...(module === null ? {} : { module }),
      chapters: made.chapters,
      notes: made.notes.map((note, i): CardsChange["notes"][number] => [notes[i]?.id ?? null, ...note]),
      remove: [...remove],
    });
    if (change === null) return invalid(ERRORS.deckUnreadable(CARD_TEXT_CAPS.bytes));
    const lines = read?.kind === "deck" ? lineReports(text, read.kept) : [];
    return answer(
      await plan.write({ v: 1, cards: change }),
      compact({
        deck: compact({ id, name: cleanLine(name), new_name: change.title, module: change.module }),
        added: notes.length - rewritten.length || undefined,
        rewritten: rewritten.length || undefined,
        deleted: remove.length || undefined,
        unchecked: checked.unchecked || undefined,
        lines,
      }),
    );
  },
};
