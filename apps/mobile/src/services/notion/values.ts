/**
 * The Notion link on this device (device value `notion`): the student's switch and consent and how the last sync ended. What the
 * sync knows of the rows is a value of its own (`notionRows`), as it is large and changes with every sync. The access is in the
 * Keychain (`keychain.ts`), never in either.
 */
import type { NotionProblem } from "@studium-autopilot/notion";

/** The consent's version (`screens/settings/notionText.ts`); raise it with anything more that goes to Notion. */
export const NOTION_CONSENT_VERSION = 1;

export interface NotionValues {
  /** Kept the same: on from connecting until the student pauses it. */
  on: boolean;
  /** When the student agreed, and to which version; null: not connected. */
  consentedAt: number | null;
  consent: number | null;
  /** The workspace's name as Notion gave it. */
  workspace: string | null;
  /** The last sync that ended with both sides the same. */
  syncedAt: number | null;
  /** `app`: a sync threw here. */
  problem: NotionProblem | "app" | null;
}

export const NO_NOTION: NotionValues = {
  on: false,
  consentedAt: null,
  consent: null,
  workspace: null,
  syncedAt: null,
  problem: null,
};
