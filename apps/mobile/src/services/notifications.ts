/**
 * Local notifications after every refresh and every change of the switch. The system asks for permission the first time
 * something is planned after the first start (no setup step asks; demo mode never asks by itself); the student's switch and a
 * denial are respected.
 */
import { berlinToday, CENTRAL_READER_VERSION, type StudyData } from "@studium-autopilot/core";
import type { SyncReport } from "@studium-autopilot/uni";
import type { NotificationPermission } from "../native/notifier";
import type { ConnectionsSnapshot } from "../state/connections";
import { dateChanges } from "./dateChanges";
import { planNotifications, remindedDates } from "./notificationPlan";
import { dateChangesTarget, NEW_DOCUMENTS_TARGET, reminderTarget } from "./notificationTarget";
import { dateChangesText, newDocumentsText, notificationText } from "./notificationText";
import { setDevice, type Runtime } from "./runtime";

export async function replanNotifications(rt: Runtime, study: StudyData): Promise<void> {
  const notifier = rt.deps.notifier;
  if (!rt.device.notificationsOn) {
    rt.notifications = "off";
    await notifier.replaceScheduled([]);
    return;
  }
  let permission = await notifier.permission();
  if (!rt.user.onboarded) {
    // Back at the first start (signed out of the demo) nothing is left to remind of.
    rt.notifications = notificationState(permission);
    await notifier.replaceScheduled([]);
    return;
  }
  const planned = planNotifications(study, berlinToday(rt.deps.clock), rt.deps.clock.now());
  // Demo mode (App Review, screenshots) never asks on its own; the switch in Einstellungen still does.
  if (permission === "undetermined" && planned.length > 0 && !rt.device.demo) permission = await notifier.request();
  rt.notifications = notificationState(permission);
  if (permission !== "granted") return;
  await notifier.replaceScheduled(
    planned.map((p) => ({ id: p.id, at: p.at, ...notificationText(p), target: reminderTarget(p.event.id) })),
  );
}

/**
 * What Einstellungen shows while the student's switch is on: iOS's answer. Not asked yet is not "on" (nothing rings), so the switch
 * reads off there and turning it on asks.
 */
export function notificationState(permission: NotificationPermission): ConnectionsSnapshot["notifications"] {
  return permission === "granted" ? "on" : permission;
}

/** After a background refresh: one notification for every module folder with news (never for a course's first sync). */
export async function notifyNewDocuments(rt: Runtime, report: SyncReport): Promise<void> {
  if (!rt.device.notificationsOn || !rt.device.changeNotifications.documents) return;
  const folders = report.folders.filter((folder) => folder.newDocuments > 0 || folder.newVersions > 0);
  if (!folders.length || (await rt.deps.notifier.permission()) !== "granted") return;
  await rt.deps.notifier.present({ ...newDocumentsText(folders), target: NEW_DOCUMENTS_TARGET });
}

/**
 * At the end of a refresh: the mandatory dates it moved (`dateChanges`), in one notification. The marks are stored only once
 * the student can be told, so a change found while notifications are off rings at the first refresh after they are on; the
 * first read of a central reader is a baseline. Never in the demo.
 */
export async function tellDateChanges(rt: Runtime, study: StudyData): Promise<void> {
  // The demo's deadlines move with the day (docs/demo.md): every refresh would tell them as moved.
  if (rt.device.demo || !rt.user.onboarded || !rt.device.notificationsOn) return;
  // Until a fetch under this reader applied the dates (a new reader forgets the checksums), they are the old reader's: compared
  // later, its reading would ring as a move.
  if (!rt.reference.checksums["termine.json"]) return;
  if ((await rt.deps.notifier.permission()) !== "granted") return;
  const today = berlinToday(rt.deps.clock);
  const stored = rt.device.remindedDates;
  const before = stored?.reader === CENTRAL_READER_VERSION ? stored.marks : null;
  const { changes, marks } = dateChanges(before, remindedDates(study, today), today);
  if (changes.length)
    await rt.deps.notifier.present({ ...dateChangesText(changes, today), target: dateChangesTarget(changes) });
  await setDevice(rt, "remindedDates", { reader: CENTRAL_READER_VERSION, marks });
}
