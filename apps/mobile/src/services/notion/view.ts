/** The Notion link's part of the snapshot (`state/notion.ts`); `snapshot.ts` memoises it on its inputs. */
import type { NotionState } from "@studium-autopilot/notion";
import { EMPTY_STATE } from "@studium-autopilot/notion";
import type { NotionSnapshot } from "../../state/notion";
import { NO_NOTION, type NotionValues } from "./values";

export function notionView(
  values: NotionValues,
  state: NotionState,
  available: boolean,
  running: boolean,
  progress: { done: number; total: number } | null,
  paused: boolean,
): NotionSnapshot {
  return {
    available,
    connected: values.consentedAt !== null,
    on: values.on,
    workspace: values.workspace,
    pageUrl: state.structure?.page.url || null,
    syncedAt: values.syncedAt,
    problem: values.problem,
    running,
    progress,
    paused,
  };
}

/** Before the store is loaded. */
export const NO_NOTION_VIEW = notionView(NO_NOTION, EMPTY_STATE, false, false, null, false);
