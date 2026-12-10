/**
 * The marks of what the student saw (new documents, a change, the timetable's changes): their part of the store's actions, which
 * `createAppStore` spreads into its own. Each is a synced write, so it runs as an `act` and publishes a snapshot.
 */
import { markTimetableChangesSeen } from "../services/changes";
import { markChangesSeen, markDocumentsSeen } from "../services/documents";
import type { Act } from "./learningActions";
import type { AppActions } from "./store";

type SeenActions = Pick<AppActions, "markDocumentsSeen" | "markChangesSeen" | "markTimetableChangesSeen">;

export function seenActions(act: Act): SeenActions {
  return {
    markDocumentsSeen: act((r, ids) => markDocumentsSeen(r, ids)),
    markChangesSeen: act((r, ids) => markChangesSeen(r, ids)),
    markTimetableChangesSeen: act((r, ids) => markTimetableChangesSeen(r, ids)),
  };
}
