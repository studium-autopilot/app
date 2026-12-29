/** The Notion link's part of the snapshot (`state/notion.ts`); `snapshot.ts` memoises it on its inputs. */
import { EMPTY_STATE, type NotionState, type SourceName } from "@studium-autopilot/notion";
import type { NotionPart, NotionSnapshot } from "../../state/notion";
import { NO_NOTION, type NotionValues } from "./values";
import { NOTION_WORDS } from "./words";

export interface NotionProgress {
  part: SourceName;
  done: number;
  total: number;
}

export function notionView(
  values: NotionValues,
  state: NotionState,
  available: boolean,
  running: boolean,
  progress: NotionProgress | null,
  paused: boolean,
): NotionSnapshot {
  const partOf = (name: SourceName): NotionPart => ({
    on: values.parts[name],
    url: state.sources[name]?.url || null,
    deleted: values.deleted.includes(name),
  });
  const files = Object.values(state.files).filter((file) => file.page !== null);
  return {
    available,
    connected: values.consentedAt !== null,
    parts: { files: partOf("files"), entries: partOf("entries"), tasks: partOf("tasks") },
    files: {
      sent: files.filter((file) => file.sent !== null).length,
      linked: files.filter((file) => file.sent === null).length,
      tooLarge: files.filter((file) => file.row.hint === NOTION_WORDS.tooLarge).length,
    },
    workspace: values.workspace,
    syncedAt: values.syncedAt,
    problem: values.problem,
    running,
    progress,
    paused,
  };
}

/** Before the store is loaded. */
export const NO_NOTION_VIEW = notionView(NO_NOTION, EMPTY_STATE, false, false, null, false);
