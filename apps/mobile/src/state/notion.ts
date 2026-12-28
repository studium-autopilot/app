/**
 * The Notion link's part of the store contract (`store.ts`): what Einstellungen › Notion shows and what it
 * can do (`services/notion/`). The access never reaches the snapshot.
 */
import type { NotionReturn } from "@studium-autopilot/notion";
import type { ConnectEnd, ConnectFailure, ConnectStart } from "../services/notion/setup";
import type { NotionValues } from "../services/notion/values";

export type { ConnectEnd, ConnectFailure, ConnectStart };

export interface NotionSnapshot {
  /** This build can connect; the Windows app can't yet. */
  available: boolean;
  connected: boolean;
  on: boolean;
  workspace: string | null;
  /** The page in Notion, once it is made. */
  pageUrl: string | null;
  syncedAt: number | null;
  problem: NotionValues["problem"];
  running: boolean;
  progress: { done: number; total: number } | null;
  /** Signed out of the university or in the demo: nothing goes. */
  paused: boolean;
}

export interface NotionActions {
  startConnect(): Promise<ConnectStart>;
  /** With the link the browser came back by; connected, the first sync starts. */
  finishConnect(back: NotionReturn): Promise<ConnectEnd>;
  setNotionOn(on: boolean): Promise<void>;
  syncNow(): Promise<void>;
  /** Makes the page again after the student deleted it in Notion. */
  startOver(): Promise<void>;
  /** False when Notion couldn't be told; the link is gone from this device either way. */
  disconnect(): Promise<boolean>;
}
