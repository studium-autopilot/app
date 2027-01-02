import type { FolderState, PickProblem } from "../../native/folderChoice";
import type { PreparedFile } from "../../state/documents";
import type { DocumentStorageStatus } from "../../state/store";
import { joinParts } from "../../ui/text";

export type StorageRoot = DocumentStorageStatus["active"];
/** "PC": the Windows app; "Android": a phone or tablet with Android (`deviceWord`). */
export type DeviceWord = "iPad" | "iPhone" | "PC" | "Android";

/** "diesem iPhone", "diesem PC", on Android "diesem Gerät": Android names no device after itself. */
export const thisDevice = (device: DeviceWord): string => `diesem ${device === "Android" ? "Gerät" : device}`;

/** Where the Windows app keeps the documents until the student picks another folder, as Explorer names it. */
export const DESKTOP_FOLDER = "Dokumente › Studium Autopilot";

const desktopPlace = (folder: string) => `In ${folder}, zu öffnen im Explorer und mit deinen Standard-Apps`;

const PICK_PROBLEM: Readonly<Record<Exclude<PickProblem, "notLocal">, string>> = {
  refused: "Dorthin können die Unterlagen nicht. Wähl einen anderen Ordner.",
  cloud:
    "Deine Unterlagen liegen zum Teil nur in der Cloud, etwa in OneDrive, und bleiben, wo sie sind. Verbinde dich mit dem Internet und " +
    "wähl den Ordner noch einmal.",
  full: "Dort ist nicht genug Platz. Deine Unterlagen bleiben, wo sie sind.",
  failed:
    "Das Verschieben hat nicht geklappt, deine Unterlagen bleiben, wo sie sind. Schließ offene Dateien und versuch es noch einmal.",
};

/** The Windows app's folder in the login's page and in Einstellungen: a tap opens Windows' folder dialog, and everything moves there. */
export function desktopFolderRow(
  state: FolderState | null,
  problem: PickProblem | null,
): { detail: string; warn: boolean; moving: boolean } {
  const folder = (state && state.kind !== "none" && state.name) || DESKTOP_FOLDER;
  if (state?.kind === "ready" && state.moving) return { detail: "Verschiebe Unterlagen …", warn: false, moving: true };
  if (problem && problem !== "notLocal") return { detail: PICK_PROBLEM[problem], warn: true, moving: false };
  if (state?.kind === "lost")
    return {
      detail: `Die App erreicht ${folder} nicht mehr. Schließ das Laufwerk wieder an, oder wähl einen anderen Ordner.`,
      warn: true,
      moving: false,
    };
  return { detail: desktopPlace(folder), warn: false, moving: false };
}

/**
 * The places, with what each gives and costs: the setup step and the Einstellungen menu. On iOS two to choose from; the Windows
 * app has one, which says where it is and how the files open (`desktopFolderRow`); Android has the folder the student picked (`folderRow`).
 */
export function storageChoices(device: DeviceWord): { key: StorageRoot; label: string; meta: string }[] {
  if (device === "PC")
    return [
      {
        key: "device",
        label: "Auf diesem PC",
        meta: desktopPlace(DESKTOP_FOLDER),
      },
    ];
  if (device === "Android")
    return [{ key: "device", label: "Auf diesem Gerät", meta: "In deinem Ordner, zu öffnen mit deinen anderen Apps" }];
  return [
    { key: "icloud", label: "iCloud Drive", meta: joinParts("Auf iPhone, iPad und Mac", "belegt iCloud-Speicher") },
    // The Files app's own name for the place, so the folder is easy to find there.
    { key: "device", label: `Auf meinem ${device}`, meta: "Nur auf diesem Gerät" },
  ];
}

/** Why the files aren't in iCloud Drive as the student chose, or null; never on Windows and Android, which have no iCloud. */
export function storageProblem(status: DocumentStorageStatus, device: DeviceWord): string | null {
  if (device === "PC" || device === "Android") return null;
  switch (status.problem) {
    case "icloud-off":
      return `iCloud Drive ist aus, die Unterlagen liegen vorerst auf diesem ${device}.`;
    case "icloud-full":
      return `iCloud-Speicher voll, neue Unterlagen liegen vorerst nur auf diesem ${device}.`;
    default:
      return null;
  }
}

/** The Einstellungen row's second line: moving, else the problem, else what the current place means. */
export function storageDetail(status: DocumentStorageStatus, device: DeviceWord): { text: string; warn: boolean } {
  if (status.moving) return { text: "Verschiebe Unterlagen …", warn: false };
  const problem = storageProblem(status, device);
  if (problem) return { text: problem, warn: true };
  return { text: storageChoices(device).find((choice) => choice.key === status.active)?.meta ?? "", warn: false };
}

/**
 * Where the documents of the student's courses land, as a lock card says it: the Files app on iOS, the student's folder on Windows and
 * Android.
 */
export const documentsLanding = (device: DeviceWord): string =>
  device === "PC" || device === "Android" ? `in deinem Ordner auf ${thisDevice(device)}` : "in der Dateien-App";

/** A toast when a file can't be opened or shared yet; null when it is ready. */
export function preparedText(prepared: PreparedFile): string | null {
  switch (prepared) {
    case "pending":
      return "Die Datei ist noch nicht bereit. Versuch es gleich noch einmal.";
    case "missing":
      return "Die Datei gibt es auf diesem Gerät nicht mehr.";
    case "failed":
      return "iCloud konnte die Datei nicht laden.";
    default:
      return null;
  }
}
