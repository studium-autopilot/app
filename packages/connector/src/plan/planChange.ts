/**
 * A Lernplan change as the plan inbox keeps it and the app applies it: chapter ids of one module ticked or unticked as understood,
 * and the share. The ids are the snapshot's row ids (`AgentPlanChapter.id`), checked against the snapshot when the assistant
 * sent them, and module and semester come from the snapshot, so with an id they make the exact chapter key
 * (`chapterKey(module, semester, id)`). The share is one of the three the app's sheet offers ("Alles verstanden nach" 60, 70 or
 * 80 %); "from the target grade" is the student's own choice, never an assistant's. A change from `delete_flashcards` names decks
 * to delete instead: the snapshot's deck ids, checked against it when sent, which only an app that announced it deletes them
 * (`DECK_DELETES_HEADER`) is sent. A new deck (`newDeck`) or changes to one deck's cards (`cards`) travel this way too, each as a
 * change of its own, only to an app that announced it takes them (`CARDS_HEADER`), and so does a chapter list for a module
 * without one (`chapterList`), only where the snapshot says its app takes one (`AgentPlan.without`). The app reads it strictly
 * (`readPlanChange`): it comes over the network, and the server that sealed it is not the student's.
 */
import {
  CARD_TEXT_CAPS,
  isAgentChapterId,
  isAgentDeckId,
  isSemesterName,
  isStoredModuleCode,
  MAX_CHAPTER_IDS,
  MAX_DECK_IDS,
  type AgentShare,
  type ModuleCode,
  type SemesterName,
} from "@studium-autopilot/core";
import { readCardsChange, type CardsChange } from "../cards/cardsChange";
import { readDeckPayload, type DeckPayload } from "../inbox/deckPayload";
import { readChapterList, type ChapterListChange } from "./chapterListChange";

/** How long a change waits for the app before the server stops serving it; the app's consent names it. */
export const PLAN_CHANGE_DAYS = 7;

export const AGENT_SHARES: readonly AgentShare[] = [60, 70, 80];

export interface PlanChange {
  v: 1;
  /** With `semester`, exactly when ids are there. */
  module?: ModuleCode;
  semester?: SemesterName;
  /** Ids to tick, in the order sent, each once; absent when none. */
  understood?: string[];
  /** Ids to untick; never one of `understood`. */
  notUnderstood?: string[];
  /** Absent: the share stays. */
  share?: AgentShare;
  /** Deck ids to delete, each once, in the order sent; absent when none. */
  deleteDecks?: string[];
  /** A deck to add, alone in its change. */
  newDeck?: DeckPayload;
  /** Changes to one deck's cards, alone in their change. */
  cards?: CardsChange;
  /** Chapters for a module without any, alone in their change. */
  chapterList?: ChapterListChange;
}

const idsOf = (value: unknown, isId: (value: unknown) => boolean = isAgentChapterId): string[] | null => {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length === 0 || !value.every(isId)) return null;
  return new Set(value).size === value.length ? [...(value as string[])] : null;
};

/**
 * The change, rebuilt field by field in one order (so two equal changes serialise alike), or null when it isn't one the server
 * makes: an unknown field, an id outside the grammar or twice, more than `MAX_CHAPTER_IDS` ids, an id both ticked and unticked,
 * ids without module and semester or those without ids, a share that isn't 60, 70 or 80 (null too), more than `MAX_DECK_IDS` deck
 * ids or one twice, or no change at all.
 */
export function readPlanChange(value: unknown): PlanChange | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (raw.newDeck !== undefined || raw.cards !== undefined || raw.chapterList !== undefined) return readAlone(raw);
  const known = ["v", "module", "semester", "understood", "notUnderstood", "share", "deleteDecks"];
  if (raw.v !== 1 || Object.keys(raw).some((key) => !known.includes(key))) return null;
  const understood = idsOf(raw.understood);
  const notUnderstood = idsOf(raw.notUnderstood);
  if (understood === null || notUnderstood === null || understood.length + notUnderstood.length > MAX_CHAPTER_IDS)
    return null;
  if (understood.some((id) => notUnderstood.includes(id))) return null;
  const ids = understood.length + notUnderstood.length > 0;
  const placed = isStoredModuleCode(raw.module) && isSemesterName(raw.semester);
  if (ids ? !placed : raw.module !== undefined || raw.semester !== undefined) return null;
  const share = raw.share;
  if (share !== undefined && !AGENT_SHARES.includes(share as AgentShare)) return null;
  const decks = idsOf(raw.deleteDecks, isAgentDeckId);
  if (decks === null || decks.length > MAX_DECK_IDS) return null;
  if (!ids && share === undefined && !decks.length) return null;
  return {
    v: 1,
    ...(ids ? { module: raw.module as ModuleCode, semester: raw.semester as SemesterName } : {}),
    ...(understood.length ? { understood } : {}),
    ...(notUnderstood.length ? { notUnderstood } : {}),
    ...(share !== undefined ? { share: share as AgentShare } : {}),
    ...(decks.length ? { deleteDecks: decks } : {}),
  };
}

/** A change that is one new deck, changes one deck's cards or gives a module its chapters, and nothing else. */
function readAlone(raw: Record<string, unknown>): PlanChange | null {
  if (raw.v !== 1 || Object.keys(raw).length !== 2) return null;
  if (raw.newDeck !== undefined) {
    const newDeck = readDeckPayload(raw.newDeck, CARD_TEXT_CAPS);
    return newDeck === null ? null : { v: 1, newDeck };
  }
  if (raw.chapterList !== undefined) {
    const chapterList = readChapterList(raw.chapterList);
    return chapterList === null ? null : { v: 1, chapterList };
  }
  const cards = readCardsChange(raw.cards);
  return cards === null ? null : { v: 1, cards };
}
