/**
 * The Lernen area's actions (docs/learning.md): decks, notes and cards with their imports, the learning session, and the study
 * plan with its ticks, daily minutes and chapter lists. `createAppStore` spreads them into its actions.
 */
import * as cards from "../services/cardActions";
import { chapterSuggestions } from "../services/chapterSuggestions";
import { cardAction } from "../services/learningLog";
import { createLearningSession } from "../services/learningSession";
import { previewObsidianImport } from "../services/obsidianImport";
import * as planActions from "../services/planActions";
import type { Runtime } from "../services/runtime";
import type { AppActions } from "./store";

/** `createAppStore`'s wrapper: runs the work on the loaded runtime and publishes the new snapshot. */
export type Act = <A extends unknown[], R>(work: (r: Runtime, ...args: A) => Promise<R>) => (...args: A) => Promise<R>;

type LearningActions = Pick<
  AppActions,
  | "addDeck"
  | "updateDeck"
  | "deleteDeck"
  | "discardEmptyDeck"
  | "setCard"
  | "moreNewCards"
  | "setLearningOptions"
  | "addNote"
  | "updateNote"
  | "deleteNote"
  | "restoreNote"
  | "previewImport"
  | "previewObsidianImport"
  | "startLearning"
  | "setTick"
  | "setUnderstood"
  | "setDailyMinutes"
  | "setPlanSettings"
  | "checkToday"
  | "saveChapterList"
  | "restoreChapterList"
  | "deleteChapterList"
  | "updateChapterList"
  | "chapterSuggestions"
>;

export function learningActions(act: Act, runtime: () => Promise<Runtime>): LearningActions {
  return {
    addDeck: act((r, input) => cards.addDeck(r, input)),
    updateDeck: act((r, deckId, patch) => cards.updateDeck(r, deckId, patch)),
    deleteDeck: act((r, deckId) => cards.removeDeck(r, deckId)),
    discardEmptyDeck: act((r, deckId) => cards.discardEmptyDeck(r, deckId)),
    setCard: act((r, cardId, action) => cardAction(r, cardId, action)),
    moreNewCards: act((r, deckId) => cards.moreNewCards(r, deckId)),
    setLearningOptions: act((r, patch) => cards.setLearningOptions(r, patch)),
    addNote: act((r, deckId, input) => cards.addNote(r, deckId, input)),
    updateNote: act((r, noteId, input) => cards.updateNote(r, noteId, input)),
    deleteNote: act((r, noteId) => cards.removeNote(r, noteId)),
    restoreNote: act((r, noteId) => cards.restoreNote(r, noteId)),
    previewImport: act((r, deckId, text) => cards.previewImport(r, deckId, text)),
    previewObsidianImport: act((r, files) => previewObsidianImport(r, files)),
    startLearning: act(async (r, scope) => createLearningSession(r, scope)),
    setTick: act((r, moduleCode, chapterKey, done) => planActions.setTick(r, moduleCode, chapterKey, done)),
    setUnderstood: act((r, moduleCode, chapterKey, done) => planActions.setUnderstood(r, moduleCode, chapterKey, done)),
    setDailyMinutes: act((r, minutes) => planActions.setTodayMinutes(r, minutes)),
    setPlanSettings: act((r, patch) => planActions.setPlanSettings(r, patch)),
    checkToday: act((r, pick, checked) => planActions.checkToday(r, pick, checked)),
    saveChapterList: act((r, input) => planActions.saveOwnList(r, input)),
    restoreChapterList: act((r, id, list) => planActions.restoreOwnList(r, id, list)),
    deleteChapterList: act((r, id) => planActions.deleteOwn(r, id)),
    updateChapterList: act((r, id, patch) => planActions.updateOwnList(r, id, patch)),
    chapterSuggestions: async (moduleCode) => chapterSuggestions(await runtime(), moduleCode),
  };
}
