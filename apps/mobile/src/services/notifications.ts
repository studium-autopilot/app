/**
 * Local notifications after every refresh and every change of the switch. The system asks for permission the first time
 * something is planned after the first start (no setup step asks; demo mode never asks by itself); the student's switch and a
 * denial are respected.
 */
import { berlinToday, CENTRAL_READER_VERSION, type StudyData } from "@studium-autopilot/core";
import type { SyncReport } from "@studium-autopilot/uni";
import type { NotificationPermission } from "../native/notifier";
import { dateChanges } from "./dateChanges";
import { answered, askSystem, runWork, withAnswer } from "./notificationAnswer";
import { planNotifications, remindedDates } from "./notificationPlan";
import { dateChangesTarget, NEW_DOCUMENTS_TARGET, reminderTarget } from "./notificationTarget";
import { dateChangesText, newDocumentsText, notificationText } from "./notificationText";
import { setDevice, type Runtime } from "./runtime";

/** Plans the reminders anew from `study`, as it is once the system has said whether the app may send them. */
export async function replanNotifications(rt: Runtime, study: () => StudyData): Promise<void> {
  if (!rt.device.notificationsOn) {
    rt.notifications = "off";
    await runWork(rt, "plan", () => rt.deps.notifier.replaceScheduled([]));
    return;
  }
  // The switch has just gone on: no answer is known until the system gives one.
  if (rt.notifications === "off") rt.notifications = "unknown";
  await withAnswer(rt, "plan", (permission) => plan(rt, study, permission));
}

/**
 * Android: learns whether reminders ring on time, and plans them anew when the answer is new. So each launch does it once: a permission taken back ends the app and deletes every alarm planned with it.
 */
async function keepPunctual(rt: Runtime, study: () => StudyData): Promise<void> {
  const allowed = (await rt.deps.notifier.punctual?.allowed()) ?? null;
  if (allowed === rt.punctualReminders) return;
  rt.punctualReminders = allowed;
  rt.changed();
  if (rt.device.notificationsOn && (await askSystem(rt)) === "granted")
    await runWork(rt, "plan", () => plan(rt, study, "granted"));
}

/** At launch and at each return to the app: what the system allows, for Einstellungen. */
export async function learnAnswers(rt: Runtime, study: () => StudyData): Promise<void> {
  if (rt.notifications === "unknown") await askSystem(rt);
  await keepPunctual(rt, study);
}

async function plan(rt: Runtime, study: () => StudyData, permission: NotificationPermission): Promise<void> {
  // An answer that came late finds a student who switched them off meanwhile: that switch has cleared them.
  if (!rt.device.notificationsOn) return;
  // Back at the first start (signed out of the demo) nothing is left to remind of.
  if (!rt.user.onboarded) return rt.deps.notifier.replaceScheduled([]);
  const planned = planNotifications(study(), berlinToday(rt.deps.clock), rt.deps.clock.now());
  // Demo mode (App Review, screenshots) never asks on its own; the switch in Einstellungen still does.
  if (permission === "undetermined" && planned.length > 0 && !rt.device.demo) askStudent(rt, study);
  if (permission !== "granted") return;
  await rt.deps.notifier.replaceScheduled(
    planned.map((p) => ({ id: p.id, at: p.at, ...notificationText(p), target: reminderTarget(p.event.id) })),
  );
}

/**
 * The system's own question, once the student can see it: with the app in front and nothing of the start before it. It waits for
 * the student, so nobody waits for it: a refresh ends, and the next one runs, while it stands.
 */
function askStudent(rt: Runtime, study: () => StudyData): void {
  if (rt.answers.asking || !rt.deps.inForeground()) return;
  rt.answers.asking = (async () => {
    await rt.deps.questionMayCome?.();
    if (rt.notifications === "undetermined" && !rt.device.demo) await question(rt, study);
  })()
    .catch((error: unknown) => rt.deps.onError?.(error, "notifications"))
    .finally(() => (rt.answers.asking = null));
}

async function question(rt: Runtime, study: () => StudyData): Promise<void> {
  const permission = await rt.deps.notifier.request();
  answered(rt, permission);
  // Left unanswered it is no reason to ask again now: the next refresh does.
  if (permission !== "undetermined") await runWork(rt, "plan", () => plan(rt, study, permission));
}

/** "Mitteilungen erlauben" in Einstellungen: turned on, the system asks if it never has, and the switch waits for the answer. */
export async function switchNotifications(rt: Runtime, on: boolean, study: () => StudyData): Promise<void> {
  await setDevice(rt, "notificationsOn", on);
  if (on && (await askSystem(rt)) === "undetermined") await question(rt, study);
  else await replanNotifications(rt, study);
}

/** After a background refresh: one notification for every module folder with news (never for a course's first sync). */
export async function notifyNewDocuments(rt: Runtime, report: SyncReport): Promise<void> {
  if (!rt.device.notificationsOn || !rt.device.changeNotifications.documents) return;
  const folders = report.folders.filter((folder) => folder.newDocuments > 0 || folder.newVersions > 0);
  if (!folders.length) return;
  // Each refresh has its own news, so none stands for another's.
  await withAnswer(rt, `documents ${rt.deps.clock.now()}`, async (permission) => {
    if (permission === "granted" && rt.device.notificationsOn && rt.device.changeNotifications.documents)
      await rt.deps.notifier.present({ ...newDocumentsText(folders), target: NEW_DOCUMENTS_TARGET });
  });
}

/**
 * At the end of a refresh: the mandatory dates it moved (`dateChanges`), in one notification. The marks are stored only once
 * the student can be told, so a change found while notifications are off rings at the first refresh after they are on; the
 * first read of a central reader is a baseline. Never in the demo.
 */
export async function tellDateChanges(rt: Runtime, study: () => StudyData): Promise<void> {
  if (!tellsDates(rt)) return;
  await withAnswer(rt, "dates", async (permission) => {
    if (permission !== "granted" || !tellsDates(rt)) return;
    const today = berlinToday(rt.deps.clock);
    const stored = rt.device.remindedDates;
    const before = stored?.reader === CENTRAL_READER_VERSION ? stored.marks : null;
    const { changes, marks } = dateChanges(before, remindedDates(study(), today), today);
    if (changes.length)
      await rt.deps.notifier.present({ ...dateChangesText(changes, today), target: dateChangesTarget(changes) });
    await setDevice(rt, "remindedDates", { reader: CENTRAL_READER_VERSION, marks });
  });
}

function tellsDates(rt: Runtime): boolean {
  // The demo's deadlines move with the day: every refresh would tell them as moved.
  if (rt.device.demo || !rt.user.onboarded || !rt.device.notificationsOn) return false;
  // Until a fetch under this reader applied the dates (a new reader forgets the checksums), they are the old reader's: compared
  // later, its reading would ring as a move.
  return Boolean(rt.reference.checksums["termine.json"]);
}
