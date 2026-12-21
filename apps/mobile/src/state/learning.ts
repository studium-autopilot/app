/**
 * The learning part of the store contract (`store.ts`): the decks and their cards as the screens see them, a card import's
 * preview, and a learning session.
 */
import type {
  CardAction,
  CardFace,
  CardStatus,
  CheckOverview,
  CollectionStats,
  Deck,
  DeckId,
  DeckStage,
  EditableOptions,
  IsoDate,
  LearningOptions,
  ListSuggestion,
  ModuleCode,
  Note,
  NoteKind,
  OwnList,
  PlanSettings,
  Rating,
  RatingPreview,
  ReviewEntry,
  SemesterName,
  TodayPick,
} from "@studium-autopilot/core";
import type { ChapterListInput } from "../services/planActions";

export interface DeckRow {
  deck: Deck;
  cardCount: number;
  newCount: number;
  dueCount: number;
  learningCount: number;
  /** New cards a daily limit holds back today ("noch 10 neue" frees them). */
  heldBack: number;
  /** On the way to learnt (`docs/learning.md` › Learnt and the check); paused decks keep theirs. */
  stage: DeckStage;
  /** Its cards that are learnt. */
  learntCount: number;
}

/** One card of a note, for the card sheet. */
export interface NoteCard {
  cardId: string;
  /** 0 front, 1 reverse, n cloze number. */
  ord: number;
  status: CardStatus;
  /** A review card's next date when it isn't due yet. */
  due: IsoDate | null;
  lapses: number;
  leech: boolean;
  /** Learnt: it comes only in a check ("Abfragen"), so `due` is null. */
  learnt: boolean;
  /** Its ratings, oldest first. */
  reviews: readonly ReviewEntry[];
}

export interface DeckPatch {
  title?: string;
  moduleCode?: ModuleCode | null;
  paused?: boolean;
}

/**
 * What a learning session goes through: every deck, a module's (`limitKey`) or one deck; with `practice` without scheduling,
 * optionally narrowed; with `check` a round of the learnt cards ("Abfragen").
 */
export interface LearningScope {
  deckId?: DeckId;
  limitKey?: string;
  practice?: boolean;
  check?: boolean;
  /** Practice only cards ever rated Again, or only leeches. */
  only?: "failed" | "leech";
  chapter?: string;
}

export interface LearningSnapshot {
  decks: readonly DeckRow[];
  /** Today over the whole collection (limits applied). */
  due: { new: number; review: number; learning: number; heldBack: number };
  notes(deckId: DeckId): readonly Note[];
  noteCards(noteId: string): readonly NoteCard[];
  stats(deckId: DeckId | null): CollectionStats;
  /** The learnt cards a check can ask: of every deck (null), a module's decks (`limitKey`) or one deck. */
  check(scope: { limitKey: string } | { deckId: DeckId } | null): CheckOverview;
  /** The options today's plan uses (the newest version). */
  options: LearningOptions;
}

export interface NoteInput {
  kind: NoteKind;
  front: string;
  back: string;
}

export interface ImportPreview {
  /** Cards that would be added, updated (history kept) or left alone. */
  added: number;
  updated: number;
  unchanged: number;
  /** Lines the parser skipped, 1-based, with an enum reason the screen words. */
  warnings: readonly { line: number; reason: string }[];
  apply(): Promise<void>;
}

export interface ObsidianFile {
  name: string;
  text: string;
}

/** "Aus Obsidian übernehmen": what the vault's deck notes and review logs would bring. */
export interface ObsidianImportPreview {
  decks: number;
  /** Decks the app doesn't have yet (the others are matched by title and module and updated). */
  newDecks: number;
  added: number;
  updated: number;
  /** Ratings not in the app yet. */
  ratings: number;
  /** Log lines of cards without an id in the vault, unreadable log lines, and card-text lines that yield no card. */
  skipped: { withoutId: number; unreadable: number; textWarnings: number };
  apply(): Promise<void>;
}

export interface LearningSessionSnapshot {
  /** Null when nothing is left today. */
  card: {
    cardId: string;
    noteId: string;
    deckId: DeckId;
    face: CardFace;
    deckTitle: string;
    moduleCode: ModuleCode | null;
  } | null;
  /** Next state per rating 1–4, for the interval under each button. */
  preview: RatingPreview | null;
  /** Cards of the session: done (answered, not coming back today) and still to come today, so `done + remaining` holds still. */
  done: number;
  remaining: number;
  canUndo: boolean;
  /** No card now, but learning steps come back later today: how many, and when the first does. */
  waiting: { count: number; nextAt: number } | null;
  /** Cards done today across all decks and the daily goal; null without a goal and in Üben. */
  goal: { today: number; goal: number } | null;
  /** The session has just reached the daily goal: no card until `keepGoing`. */
  checkpoint: boolean;
  /** `learn`: today's cards, scheduled; `practice`: Üben, nothing written; `check`: Abfragen, Gewusst or Vergessen. */
  mode: SessionMode;
  /** In a check, the cards answered Vergessen: they are back in Lernen. */
  forgotten: number;
}

export type SessionMode = "learn" | "practice" | "check";

export interface LearningSession {
  getSnapshot(): LearningSessionSnapshot;
  subscribe(listener: () => void): () => void;
  answer(rating: Rating, durationMs: number): Promise<void>;
  undo(): Promise<void>;
  /** Goes on past the daily goal's checkpoint; it isn't offered again in this session. */
  keepGoing(): Promise<void>;
  /** Suspends or buries the card on screen and goes on with the next one. */
  setCard(action: "suspend" | "bury"): Promise<void>;
  /** Plans again after the student edited a note in the card sheet, or when a learning step has come due. */
  refresh(): Promise<void>;
  close(): void;
}

export interface LearningActions {
  addDeck(input: { title: string; moduleCode: ModuleCode | null }): Promise<DeckId>;
  updateDeck(deckId: DeckId, patch: DeckPatch): Promise<void>;
  deleteDeck(deckId: DeckId): Promise<void>;
  discardEmptyDeck(deckId: DeckId): Promise<void>;
  setCard(cardId: string, action: CardAction): Promise<void>;
  moreNewCards(deckId?: DeckId): Promise<number>;
  setLearningOptions(patch: Partial<EditableOptions>): Promise<void>;
  addNote(deckId: DeckId, input: NoteInput): Promise<void>;
  updateNote(noteId: string, input: NoteInput): Promise<void>;
  deleteNote(noteId: string): Promise<void>;
  restoreNote(noteId: string): Promise<void>;
  previewImport(deckId: DeckId, text: string): Promise<ImportPreview>;
  previewObsidianImport(files: readonly ObsidianFile[]): Promise<ObsidianImportPreview>;
  startLearning(scope: LearningScope): Promise<LearningSession>;
  setTick(moduleCode: ModuleCode, chapterKey: string, done: boolean): Promise<void>;
  setUnderstood(moduleCode: ModuleCode, chapterKey: string, done: boolean): Promise<void>;
  setDailyMinutes(minutes: number): Promise<void>;
  setPlanSettings(patch: Partial<PlanSettings>): Promise<void>;
  checkToday(pick: TodayPick, checked: boolean): Promise<void>;
  saveChapterList(input: ChapterListInput): Promise<OwnList | null>;
  restoreChapterList(id: { moduleCode: ModuleCode; semester: SemesterName }, list: OwnList | null): Promise<void>;
  deleteChapterList(id: { moduleCode: ModuleCode; semester: SemesterName }): Promise<OwnList | null>;
  updateChapterList(
    id: { moduleCode: ModuleCode; semester: SemesterName },
    patch: { active?: boolean; kept?: boolean; since?: IsoDate | null },
  ): Promise<number>;
  chapterSuggestions(moduleCode: ModuleCode): Promise<ListSuggestion[]>;
}
