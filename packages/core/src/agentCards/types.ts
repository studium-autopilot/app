/**
 * Agent cards v1: every card's text and scheduling summary, for the AI connector's card tool (docs/learning.md › Cards for the
 * AI connector). The app cuts each deck into segments of at most `AGENT_CARDS_SEGMENT_BYTES` of JSON, the server stores them
 * sealed per deck, and an index says which segment holds what, so the tool opens only the segments that can match. Values that
 * change with the date (status, due date, recall chance) are worked out when the agent asks (`deriveAgentCard`), so the upload
 * changes only when the student learns or edits.
 */
import type { CardPhase, CardStatus } from "../learning/cardState";
import type { DeckId, NoteId } from "../learning/cards";
import type { CardId } from "../learning/events";
import type { Rating } from "../learning/fsrs";
import type { ModuleCode } from "../moduleCode";
import type { IsoDate } from "../time/isoDate";

export const AGENT_CARDS_VERSION = 1;

/** UTF-8 bytes of one segment's JSON at most. */
export const AGENT_CARDS_SEGMENT_BYTES = 32 * 1024;

/** A card's stored state and what its ratings say, as the agent reads it (K20: a summary, not the rating history). */
export interface AgentCardStats {
  phase: CardPhase;
  /** Index of the current learning or relearning step. */
  step: number;
  /** Review cards: the learning day the card is due; null otherwise. */
  dueDay: number | null;
  /** Learning and relearning: the instant the step is due; null otherwise. */
  dueAt: number | null;
  intervalDays: number;
  stability: number;
  difficulty: number;
  /** Instant of the last rating, null if never rated. */
  lastReviewAt: number | null;
  reps: number;
  lapses: number;
  suspended: boolean;
  leech: boolean;
  /** Learning day until whose end the card is buried, or null. */
  buriedDay: number | null;
  /** Learning day it was first learnt (its last rating while new), or null. */
  introducedDay: number | null;
  /** The newest rating, null if never rated. */
  lastRating: Rating | null;
  /** How often it was rated Again (practice's "failed" test). */
  again: number;
}

/** What a card shows, in the app's own syntax, so the agent can rewrite a deck and send it back. */
export type AgentCardText =
  | { kind: "basic"; front: string; back: string }
  /** The reverse card (`<id>-r`) has the sides swapped, as `cardFace` shows it. */
  | { kind: "reversed"; front: string; back: string; side?: "reverse" }
  /** The note's whole text with its `{{cN::answer::hint}}` gaps; `gap` is this card's number, `extra` the note's back. */
  | { kind: "cloze"; text: string; gap: number; extra: string };

export interface AgentCard {
  /** The app's card id (`<noteId>`, `<noteId>-r`, `<noteId>-c<n>`). */
  id: CardId;
  note: NoteId;
  deck: DeckId;
  chapter: string | null;
  /** Place of its note in deck order (0 first). */
  rank: number;
  text: AgentCardText;
  stats: AgentCardStats;
}

/** Worked out from the stats when the agent asks. */
export interface AgentCardNow {
  status: CardStatus;
  /**
   * Review cards not learnt yet: the day they are due (`reviewDay`, at most a week after the last rating); learnt cards: null,
   * they come back only in a check; learning steps: the day of the step; new cards: null.
   */
  due: IsoDate | null;
  /** Recall chance now (`recallChance`): review cards only. */
  recall: number | null;
}

export interface AgentCardCounts {
  notes: number;
  cards: number;
  /** Cards never learnt (phase new). */
  new: number;
  /** Cards forgotten at least once. */
  lapsed: number;
  leech: number;
  suspended: number;
}

export interface AgentCardsDeck extends AgentCardCounts {
  id: DeckId;
  title: string;
  module: ModuleCode | null;
  paused: boolean;
  /** Its segments are `first` … `first + segments − 1` of the index's list. */
  first: number;
  segments: number;
  /** Notes whose JSON alone is over the segment cap; counted in the deck, in no segment. */
  tooLarge: readonly NoteId[];
}

export interface AgentCardsSegmentInfo {
  /** Index into the index's decks. */
  deck: number;
  notes: number;
  cards: number;
  new: number;
  lapsed: number;
  leech: number;
  /** Earliest learning day a card of it is due (not new, suspended or learnt; `reviewDay` for review cards), null if none. */
  earliestDue: number | null;
}

/** A deck the app was asked to leave out (U3c: the link's budget is full): named and counted, no cards. */
export interface AgentCardsLeftOut {
  id: DeckId;
  title: string;
  module: ModuleCode | null;
  paused: boolean;
  notes: number;
  cards: number;
}

export interface AgentCardsIndex {
  v: typeof AGENT_CARDS_VERSION;
  dayStartHour: number;
  /** In the student's order, left-out decks not among them. */
  decks: readonly AgentCardsDeck[];
  segments: readonly AgentCardsSegmentInfo[];
  leftOut: readonly AgentCardsLeftOut[];
}

/** What the app uploads: the index and each segment as JSON text. */
export interface AgentCardsBuilt {
  index: string;
  segments: readonly { deck: DeckId; json: string }[];
}

export interface AgentCardsSegment {
  deck: DeckId;
  cards: readonly AgentCard[];
}

/** A value that isn't agent cards v1 says so, with the path to the first problem. */
export type AgentCardsRead<T> = { ok: true; value: T } | { ok: false; path: readonly (string | number)[] };
