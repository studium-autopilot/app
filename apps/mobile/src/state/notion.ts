/**
 * The Notion link's part of the store contract (`store.ts`): what Einstellungen › Notion shows and what it
 * can do (`services/notion/`). The access never reaches the snapshot.
 */
import type { NotionReturn, SourceName } from "@studium-autopilot/notion";
import type { ConnectEnd, ConnectFailure } from "../services/notion/setup";
import type { NotionValues } from "../services/notion/values";

export type { ConnectEnd, ConnectFailure, SourceName as NotionPartName };

export interface NotionPart {
  on: boolean;
  /** Its database in Notion, once it is made. */
  url: string | null;
  /** Off because the student deleted it there. */
  deleted: boolean;
}

export interface NotionSnapshot {
  /** This build can connect; the Windows app can't yet. */
  available: boolean;
  connected: boolean;
  parts: Readonly<Record<SourceName, NotionPart>>;
  /**
   * Documents with their file there, those that only link to ILIAS, those a larger plan would take in their newest version, and
   * those that wait for a Wi-Fi.
   */
  files: { sent: number; linked: number; tooLarge: number; waiting: number };
  /** A document's page in Notion by the document's id; null while it has none. */
  pageOf(file: string): string | null;
  workspace: string | null;
  syncedAt: number | null;
  problem: NotionValues["problem"];
  running: boolean;
  progress: { part: SourceName; done: number; total: number } | null;
  /** Signed out of the university or in the demo: nothing goes. */
  paused: boolean;
}

export interface NotionActions {
  /** Opens the sign-in in the browser. */
  startConnect(): Promise<void>;
  /** With the link the browser came back by; connected, the first sync starts. */
  finishConnect(back: NotionReturn): Promise<ConnectEnd>;
  /** Before connecting too: what it will bring. Off, the database stays in Notion as it is. */
  setNotionPart(part: SourceName, on: boolean): Promise<void>;
  syncNow(): Promise<void>;
  /** False when Notion couldn't be told; the link is gone from this device either way. */
  disconnect(): Promise<boolean>;
}
