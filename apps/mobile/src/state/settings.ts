/** Device-local settings snapshot and action contracts (`store.ts`, `state/settingsActions.ts`). */
import type { BarVersion } from "../runtime/bars";
import type { TodayLook } from "../runtime/todayLooks";
import type { RelayStatus } from "./relay";

/** The module page's two parts in one column: "Überblick" and "Unterlagen". */
export type ModulePart = "overview" | "files";

/** Termine's switch "Pflicht | Alles": only what the student must do or attend, or the optional offers too. */
export type DatesView = "required" | "all";

export interface DeviceSettings {
  appearance: "system" | "light" | "dark";
  /** Whose colours the app wears, in light and in dark: the Obsidian template's (the default), or its own ("Farben wie das App-Symbol"). */
  colourSet: "app" | "obsidian";
  documentStorage: DocumentStorageStatus;
  /** Einstellungen › Mitteilungen: tell the timetable's changes, and ILIAS's. */
  changeNotifications: { timetable: boolean; ilias: boolean; documents: boolean };
  /** The wide sidebar shows the semester's modules under Studium (the default). */
  sidebarModules: boolean;
  /** The sidebar the student chose; null: by the window's width. */
  sidebar: "wide" | "narrow" | null;
  /** The bar's version the student tries (`BAR_TRIAL`); null: the app's. */
  barVersion: BarVersion | null;
  /** Heute's design on a phone the student tries (`LOOK_TRIAL`); null: the app's. */
  todayLook: TodayLook | null;
  /** The module page's part in one column: the one the student used last, on any module; Unterlagen at first. */
  modulePart: ModulePart;
  /** Termine's switch, as the student left it; Pflicht at first (Philip, 23.12.). */
  datesView: DatesView;
  /** The student put away Heute's card asking for the Uni-Login. */
  loginCardPutAway: boolean;
  /**
   * "Mein Studiengang fehlt": the programme the student named, whether the request went out yet, and whether a terminal
   * refusal stopped automatic retries. This device's only.
   */
  programmeRequest: { programme: string; sent: boolean; refused?: true } | null;
  /** iCloud's. */
  sync: SyncStatus;
  /** Our relay's, with its devices; `supported` false in a build without it. */
  relay: RelayStatus;
}

export type SyncProblem =
  | "unavailable"
  | "offline"
  | "removed"
  | "no-key"
  | "paused"
  | "writes-paused"
  | "full"
  | "newer-app";

export interface SyncStatus {
  /** This build can sync through this backend; false: no sync and no switch. */
  supported: boolean;
  /** The student's switch; demo mode never syncs, whatever it says. */
  on: boolean;
  running: boolean;
  /** When a sync last read and wrote everything it had to. */
  lastSyncAt: number | null;
  problem: SyncProblem | null;
}

/** Where the documents live: the setup step, Einstellungen "Speicherort der Unterlagen" and the notice atop Unterlagen. */
export interface DocumentStorageStatus {
  chosen: "icloud" | "device" | null;
  active: "icloud" | "device";
  moving: boolean;
  problem: "icloud-off" | "icloud-full" | null;
}

export interface SettingsActions {
  setAppearance(appearance: DeviceSettings["appearance"]): Promise<void>;
  /** Einstellungen › Darstellung: the app and its widgets change at once. */
  setColourSet(colourSet: DeviceSettings["colourSet"]): Promise<void>;
  /** Moves documents to iCloud Drive or back to the device. */
  setDocumentStorage(root: "icloud" | "device"): Promise<void>;
  /** Einstellungen › Unterlagen und Daten: iCloud sync on or off. */
  setSync(on: boolean): Promise<void>;
  setNotifications(on: boolean): Promise<void>;
  /** Einstellungen › Mitteilungen: one kind of change on or off. */
  setChangeNotifications(kind: "timetable" | "ilias" | "documents", on: boolean): Promise<void>;
  /** The sidebar's modules under Studium folded or unfolded; it opens that way next time. */
  setSidebarModules(open: boolean): Promise<void>;
  /** The sidebar wide or narrow where the window has the room for both. */
  setSidebar(sidebar: "wide" | "narrow"): Promise<void>;
  /** Which of the bar's versions this device tries (`bars.ts` › BAR_TRIAL). */
  setBarVersion(version: BarVersion): Promise<void>;
  setTodayLook(look: TodayLook): Promise<void>;
  /** The module page's part chosen in one column; the next module page opens on it. */
  setModulePart(part: ModulePart): Promise<void>;
  /** Termine's switch; the page opens on it next time. */
  setDatesView(view: DatesView): Promise<void>;
  /** "Später" on Heute's card asking for the Uni-Login: it doesn't come back on this device. */
  putAwayLoginCard(): Promise<void>;
}
