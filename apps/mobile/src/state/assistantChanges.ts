/**
 * What a linked assistant changed in the Lernplan and which decks it deleted, as the line on Heute, in the Lernplan and under
 * Karteikarten shows it („Von deinem Assistenten …“, `services/assistantChanges.ts`), and what the student can do about it:
 * Rückgängig and OK. A record is a device value of its own,
 * so it outlives Trennen and a link the server forgot: the changes are the student's data by then.
 */
import type { ClientKind } from "@studium-autopilot/connector/client";
import type { AgentShare, ModuleCode } from "@studium-autopilot/core";

/** A deck a change deleted, as its record keeps it: for the line and for Rückgängig (`services/deckDeletes.ts`). */
export interface DeletedDeck {
  id: string;
  /** Its name when it went, for the line. */
  title: string;
  /** The notes that went with it. */
  notes: readonly string[];
  /**
   * The stamp of its tombstones (time and device), the deck's and each note's alike: Rückgängig takes back that deletion only, never
   * a later one (the student's own Löschen of the deck or of one card, here or synced in).
   */
  at?: number;
  by?: string;
}

/** A tick as the change found it and left it: the key, then 1 for ticked and 0 for not (no row reads as not). */
export type ChangedTick = readonly [key: string, before: 0 | 1, after: 0 | 1];

export interface AssistantChange {
  /** The change's id on the server. */
  id: string;
  /** The connection that sent it, as the listing named it when the app applied it; null when it no longer did. */
  from: { client: string; kind: ClientKind } | null;
  sent: number;
  appliedAt: number;
  /** The module whose chapters it ticked; null for a change of the share alone, or one that didn't open. */
  module: ModuleCode | null;
  /**
   * Each key it wrote, in the order the rules made them, also one that already held (before = after): the line shows and
   * Rückgängig sets back only those it moved.
   */
  rows: readonly ChangedTick[];
  /** „Alles verstanden nach“ before and after, when it wrote it (also when it already held; the line shows it only when moved). */
  share?: readonly [before: AgentShare | null, after: AgentShare];
  /** Chapters it named that the module's list doesn't have now (the list changed since the assistant read it). */
  missing: number;
  /** Items it left because the student decided a key of theirs after it was sent: the student's stay. */
  kept: number;
  /** The student set „Alles verstanden nach“ to another value after it was sent, so theirs stayed. */
  shareKept: boolean;
  /** It didn't open with this device's key, or wasn't a change: nothing was applied. */
  broken: boolean;
  /** The decks it deleted, with their notes; absent when it deleted none. */
  decks?: readonly DeletedDeck[];
  /** Decks it named that were gone already (the student or another change deleted them since the assistant read them). */
  decksGone?: number;
  /** Decks it named that the student changed (the deck or a card of it) after it was sent: the student's stay. */
  decksKept?: number;
}

/** How long a record shows and can be undone, unless OK or Rückgängig ends it first; the consent and the privacy policy say 7 days. */
export const ASSISTANT_CHANGE_DAYS = 7;
/**
 * How many Lernplan changes can be undone, newest first, as the consent says. Only a record that moved something in the Lernplan
 * takes one of these places; every other one (it deleted decks, moved nothing, didn't open) stays its 7 days, bounded by the plan
 * inbox's 50 writes a day.
 */
export const MAX_ASSISTANT_CHANGES = 10;

const DAY_MS = 86_400_000;

/** Whether a change moved something in the Lernplan: a tick or the share, not only written as it was. */
export const movedPlan = ({ rows, share }: Pick<AssistantChange, "rows" | "share">): boolean =>
  rows.some(([, before, after]) => before !== after) || (share !== undefined && share[0] !== share[1]);

/** What is left of a record that moved the Lernplan and deleted decks once its place among the 10 is gone: the decks. */
const onlyDecks = ({ share: _, ...record }: AssistantChange): AssistantChange => ({
  ...record,
  module: null,
  rows: [],
  missing: 0,
  kept: 0,
  shareKept: false,
});

/**
 * The records still shown: of the last 7 days, newest first, with the 10 newest Lernplan changes. A record that did both counts as
 * a Lernplan change; past the 10 its deleted decks stay for their 7 days without what it did in the Lernplan, so that each
 * sentence of the consent holds.
 */
export function shownChanges(records: readonly AssistantChange[], now: number): AssistantChange[] {
  let places = MAX_ASSISTANT_CHANGES;
  return [...records]
    .filter((record) => now - record.appliedAt < ASSISTANT_CHANGE_DAYS * DAY_MS)
    .sort((a, b) => b.appliedAt - a.appliedAt)
    .flatMap((record) => {
      if (!movedPlan(record)) return [record];
      places -= 1;
      if (places >= 0) return [record];
      return record.decks?.length ? [onlyDecks(record)] : [];
    });
}

/** What Rückgängig did: ticks set back, decks brought back, and what the student had changed since, which stays. */
export interface UndoOutcome {
  /** Ticks, the share and decks set back. */
  undone: number;
  /** Chapters the student changed since, which stay. */
  kept: number;
  /** „Alles verstanden nach“ the student changed since, which stays. */
  shareKept: boolean;
}

export interface AssistantChangeActions {
  /** Lernplan or Heute got focus: asks the server when its last word is a minute old, then applies what came. */
  checkPlanChanges(): Promise<void>;
  /**
   * Rückgängig: every change the line shows, newest first, only where a tick or the share still holds the assistant's value; a
   * deleted deck comes back with its cards.
   */
  undoAssistantChanges(): Promise<UndoOutcome>;
  /** OK: the line goes; the changes stay. */
  dismissAssistantChanges(): Promise<void>;
}
