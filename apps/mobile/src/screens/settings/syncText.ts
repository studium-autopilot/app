import type { IsoDate } from "@studium-autopilot/core";
import type { SyncStatus } from "../../state/store";
import { instant, joinParts } from "../../ui/text";
import { thisDevice, type DeviceWord } from "./storageText";

/**
 * The second line of "Auf allen deinen Geräten" (Einstellungen › Unterlagen und Daten, docs/sync.md › Switch): why sync can't
 * run, in `warn`; else when it last ran; switched off, that what iCloud holds stays there, since turning it off deletes nothing.
 */
export function syncDetail(
  status: SyncStatus,
  demo: boolean,
  device: DeviceWord,
  today: IsoDate,
): { text: string; warn: boolean } {
  if (demo) return { text: "Nicht im Demo-Modus", warn: false };
  if (!status.on) return { text: "Was schon in iCloud liegt, bleibt dort", warn: false };
  switch (status.problem) {
    case "unavailable":
      return { text: `iCloud Drive ist aus, deine Änderungen bleiben vorerst auf ${thisDevice(device)}.`, warn: true };
    case "full":
      return { text: `iCloud-Speicher voll, deine Änderungen warten auf ${thisDevice(device)}.`, warn: true };
    case "newer-app":
      return { text: "Ein anderes Gerät hat eine neuere Version der App. Aktualisiere sie hier.", warn: true };
    default:
      break;
  }
  if (status.lastSyncAt !== null)
    return { text: joinParts("Über iCloud", `zuletzt ${instant(status.lastSyncAt, today)}`), warn: false };
  return { text: status.running ? "Gleicht über iCloud ab …" : "Über iCloud", warn: false };
}
