import type { PreparedFile } from "../../state/documents";
import type { DocumentStorageStatus } from "../../state/store";
import { joinParts } from "../../ui/text";

export type StorageRoot = DocumentStorageStatus["active"];
/** "PC": the Windows app; "Android": a phone or tablet with Android (`deviceWord`). */
export type DeviceWord = "iPad" | "iPhone" | "PC" | "Android";

/** "diesem iPhone", "diesem PC", on Android "diesem Gerät": Android names no device after itself. */
export const thisDevice = (device: DeviceWord): string => `diesem ${device === "Android" ? "Gerät" : device}`;

/**
 * Where the Windows app keeps the documents, as Explorer names the folder: always there, since Windows has no iCloud Drive
 * (docs/desktop.md › Files).
 */
export const DESKTOP_FOLDER = "Dokumente › Studium Autopilot";

/**
 * The places, with what each gives and costs: the setup step and the Einstellungen menu. On iOS two to choose from; the Windows
 * app has one, which says where it is and how the files open; Android has the folder the student picked (`folderRow`).
 */
export function storageChoices(device: DeviceWord): { key: StorageRoot; label: string; meta: string }[] {
  if (device === "PC")
    return [
      {
        key: "device",
        label: "Auf diesem PC",
        meta: `In ${DESKTOP_FOLDER}, zu öffnen im Explorer und mit deinen Standard-Apps`,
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
 * Where the documents of the student's courses land, as a lock card says it: the Files app on iOS, the folder on Windows, the
 * folder the student picks on Android.
 */
export const documentsLanding = (device: DeviceWord): string =>
  device === "PC"
    ? `in deinem Ordner ${DESKTOP_FOLDER}`
    : device === "Android"
      ? "in deinem Ordner auf diesem Gerät"
      : "in der Dateien-App";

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
