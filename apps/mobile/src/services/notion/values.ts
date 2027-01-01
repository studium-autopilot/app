/**
 * The Notion link on this device (device value `notion`): the student's switch and consent and how the last sync ended. What the
 * sync knows of the rows is a value of its own (`notionRows`), as it is large and changes with every sync. The access is in the
 * Keychain (`keychain.ts`), never in either.
 */
import type { NotionProblem, SourceName } from "@studium-autopilot/notion";

/** The consent's version (`screens/settings/notionText.ts`); raise it with anything more that goes to Notion. */
export const NOTION_CONSENT_VERSION = 1;

export interface NotionValues {
  /** What goes to Notion: the documents alone until the student adds more. */
  parts: Readonly<Record<SourceName, boolean>>;
  /** Parts switched off because the student deleted their database in Notion. */
  deleted: readonly SourceName[];
  /** When the student agreed, and to which version; null: not connected. */
  consentedAt: number | null;
  consent: number | null;
  /** The workspace's name as Notion gave it. */
  workspace: string | null;
  /** The workspace the rows are known of; its name alone may be another one's too. */
  workspaceId: string | null;
  /** The last sync that ended with both sides the same. */
  syncedAt: number | null;
  /** The documents that sync left for a Wi-Fi. */
  waiting: number;
  /** `app`: a sync threw here. */
  problem: NotionProblem | "app" | null;
}

export const NO_NOTION: NotionValues = {
  parts: { files: true, entries: false, tasks: false },
  deleted: [],
  consentedAt: null,
  consent: null,
  workspace: null,
  workspaceId: null,
  syncedAt: null,
  waiting: 0,
  problem: null,
};
