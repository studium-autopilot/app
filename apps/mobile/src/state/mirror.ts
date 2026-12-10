/**
 * The mirror's part of the store contract (`store.ts`): what Einstellungen › Unterlagen und Daten › Eigener Server and the sheet
 * `/eigener-server` show, and what they can do (`services/mirror/`, docs/mirror.md). The password never reaches the snapshot.
 */
import type { MirrorLogin, MirrorCheck } from "../services/mirror/setup";
import type { MirrorProblem } from "../services/mirror/values";

export type { MirrorCheck, MirrorLogin, MirrorProblem };

export interface MirrorSnapshot {
  /** This build can mirror. */
  available: boolean;
  /** The student agreed and a server is set up. */
  setUp: boolean;
  /** The switch: pushing. */
  on: boolean;
  /** The folder's address as stored, and the user name; null before setup. */
  address: string | null;
  user: string | null;
  /** Files the manifest on the server names, and files to mirror, after the last push. */
  files: number;
  total: number;
  /** The last push after which the server held every file. */
  completeAt: number | null;
  contactAt: number | null;
  problem: MirrorProblem | null;
  pushing: boolean;
  /** Demo mode: nothing goes to a real server (the demo's files would take the place of the student's). */
  paused: boolean;
}

export interface MirrorActions {
  /** "Verbindung prüfen" in the sheet, with what was typed; nothing is stored. */
  checkMirrorLogin(login: MirrorLogin): Promise<MirrorCheck>;
  /** "Zustimmen und einschalten" / "Sichern": checked first, stored only when the check worked; the first push follows. */
  enableMirror(login: MirrorLogin): Promise<MirrorCheck>;
  /** "Verbindung prüfen" in Einstellungen, with what is stored. */
  checkMirror(): Promise<MirrorCheck>;
  setMirrorOn(on: boolean): Promise<void>;
  /** "Dieses Gerät übernehmen": another device's copy there makes way for this one's. */
  takeOverMirror(): Promise<void>;
  /** "Auf dem Server löschen": `studium-autopilot/` goes there, the switch goes off. */
  deleteMirrorOnServer(): Promise<"deleted" | "no-password" | "unreachable" | "login" | "full" | "server">;
  /** "Server entfernen": address, user, password and consent go from this device. */
  forgetMirror(): Promise<void>;
}
