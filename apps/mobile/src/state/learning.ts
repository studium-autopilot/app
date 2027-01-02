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
  SessionSummary,
  SemesterName,
  TodayPick,
} from "@studium-autopilot/core";
import type { ChapterListInput } from "../services/planActions";
import type { PlanAnswer, PlanBefore } from "../services/planSetup";

export interface DeckRow {
  deck: Deck;
  cardCount: number;
  newCount: number;
  dueCount: number;
  learningCount: number;
  /** New cards a daily limit holds back today ("noch 10 neue" frees them). */
  heldBack: number;
  exam: DeckExam | null;
  /** On the way to learnt; paused decks keep theirs. */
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
  /** Cards in a learning step that falls due later today, too late to be counted in `due` now. */
  laterToday: number;
  /** The next day within a week that brings cards, new ones within the daily limits among them; null when none does. */
  nextDay(): { date: IsoDate; count: number } | null;
  /**
   * What the student's own answers say about their memory (`memoryFit.ts`): how many count so far, whether first repeats come
   * sooner or later than usual, and the FSRS weights that follow.
   */
  memory: { answers: number; pace: "sooner" | "usual" | "later"; weights: readonly number[] };
  /** The options today's plan uses (the newest version). */
  options: LearningOptions;
}

/** The exam of a deck's module: ahead, or over (written or the module passed; `date` null when none is known). */
export type DeckExam =
  | {
      over: false;
      date: IsoDate;
      estimated: boolean;
      /** New cards a day where the limits alone would leave some unseen; null while they do. */
      newPerDay: number | null;
      /** Even at the most new cards a day some stay unseen. */
      tooMany: boolean;
    }
  | { over: true; date: IsoDate | null };

export interface NoteInput {
  kind: NoteKind;
  front: string;
  back: string;
  /** The heading it stands under in its deck; a new card without one has none. */
  chapter?: string | null;
}

/** What a finished session can go on with: new cards a daily limit held back, or another round of learnt ones. */
export interface MoreCards {
  kind: "new" | "check";
  count: number;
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

export interface LearningSessionSnapshot {
  /** Counts up each time a card is put on screen: the same card straight again is a new showing, its answer hidden. */
  showing: number;
  /** Null when nothing is left today. */
  card: {
    cardId: string;
    noteId: string;
    deckId: DeckId;
    face: CardFace;
    deckTitle: string;
    moduleCode: ModuleCode | null;
    chapter: string | null;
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
  /** Offered once no card is left. */
  more: MoreCards | null;
  summary: SessionSummary;
}

export type SessionMode = "learn" | "practice" | "check";

export interface LearningSession {
  getSnapshot(): LearningSessionSnapshot;
  subscribe(listener: () => void): () => void;
  answer(rating: Rating, durationMs: number): Promise<void>;
  undo(): Promise<void>;
  /** Goes on past the daily goal's checkpoint; it isn't offered again in this session. */
  keepGoing(): Promise<void>;
  /** Goes on with what `more` offers. */
  goOn(): Promise<void>;
  /** Suspends or buries the card on screen and goes on with the next one; `undo` takes it back. */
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
  /**
   * The edit and, with `deckId`, the move into that deck as its last card, in one write; the card keeps its learning progress and
   * whatever `input` leaves out.
   * "noDeck": that deck is gone (another device deleted it), and nothing was written.
   */
  updateNote(noteId: string, input: Partial<NoteInput>, deckId?: DeckId): Promise<"saved" | "noDeck">;
  deleteNote(noteId: string): Promise<void>;
  restoreNote(noteId: string): Promise<void>;
  previewImport(deckId: DeckId, text: string): Promise<ImportPreview>;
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
  /** "Wo stehst du?" answered: ticks, chapter lists and the plan's start at once. Returns the way back. */
  setUpPlan(answer: PlanAnswer): Promise<PlanBefore>;
  /** "Rückgängig" after it: everything as it was. */
  undoPlanSetup(before: PlanBefore): Promise<void>;
}
