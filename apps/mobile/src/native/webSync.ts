/**
 * Web harness only (`scripts/web-shot.mjs --sync`, query `saSync`): a stand-in for iCloud in the page's memory, so the sync row in
 * Einstellungen › Unterlagen und Daten and a first start on a further device can be seen in a browser. Sync never runs in demo
 * mode, so these show with `--no-demo`.
 * - `empty`: iCloud on, nothing in it yet;
 * - `restore`: another device of the student synced (profile, a passed module, a to-do): a first start merges it and is skipped;
 * - `off`: nobody signed in to iCloud, or iCloud Drive off for the app;
 * - `full`: the student's iCloud storage is full.
 */
import { encodeStateFile, STATE_FILE, type Clock, type SyncRow } from "@studium-autopilot/core";
import type { SyncBackend } from "../services/sync/backend";
import { memoryCloud } from "../services/sync/memoryCloud";

export const WEB_SYNC_STARTS = ["empty", "restore", "off", "full"] as const;
export type WebSyncStart = (typeof WEB_SYNC_STARTS)[number];

const MINUTE = 60_000;

export function webSync(start: WebSyncStart, clock: Clock): SyncBackend {
  const cloud = memoryCloud();
  if (start === "restore") {
    const t = clock.now() - 30 * MINUTE;
    const row = (kind: string, key: string, value: unknown): SyncRow => ({
      kind,
      key,
      value: JSON.stringify(value),
      t,
      device: "dWebMac",
      deleted: false,
    });
    const rows = [
      row("profile", "profile", { studyStart: "WS 2025/26", track: "economics", leaveSemesters: [], onboarded: true }),
      row("module", "B110", { code: "B110", status: "passed", grade: 2 }),
      row("todo", "web1", { id: "web1", text: "Auf dem Mac notiert", done: false, position: 0 }),
    ];
    cloud.put("dWebMac", STATE_FILE, encodeStateFile("dWebMac", rows).text);
  }
  return cloud.backend({ online: () => start !== "off", full: () => start === "full" });
}
