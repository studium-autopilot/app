/**
 * Änderungen (Notifications): what changed in the timetable and in ILIAS, each rung once. The timetable's
 * changes come from comparing each stored source with its new read whenever a refresh replaces one (`timetableChanges`: the Alma
 * feed, the central data), no request of its own; they stay on this device until the student opened Änderungen, here or on
 * another device (`seenChanges`, synced), or their day passed, and ring at the end of a refresh until one notification said them, so a refresh iOS ends early loses none. ILIAS's are
 * the document sync's open changes (`ChangeRow`, `markChangesSeen`), rung by the refresh that found them when `ringsInIlias`.
 */
import {
  addDays,
  berlinToday,
  changeGroups,
  mergeChanges,
  shownChanges,
  timetableChanges,
  toBerlin,
  type IsoDate,
  type SessionChange,
  type Timetable,
} from "@studium-autopilot/core";
import { loadUserState, putUserSetting } from "../data/userRepo";
import { byStudent } from "../data/userRows";
import type { ChangeEntry, DocumentsSnapshot } from "../state/documents";
import { withAnswer } from "./notificationAnswer";
import { ILIAS_CHANGES_TARGET, TIMETABLE_CHANGES_TARGET } from "./notificationTarget";
import { iliasChangesText, timetableChangesText, type IliasChangeCount } from "./notificationText";
import { writeRows } from "./rowWrite";
import { setDevice, type Runtime } from "./runtime";

/** A change of a session in the next two weeks rings; a later one waits on Heute and rings when its day comes this close. */
export const NOTIFY_DAYS = 14;

/** A refresh replaced a stored timetable (`before`) with a new read (`after`): its changes join the open ones. */
export async function noteTimetableChanges(rt: Runtime, before: Timetable, after: Timetable): Promise<void> {
  const open = openChangesWith(rt, before, after);
  if (open) await setDevice(rt, "sessionChanges", open);
}

/** The open changes once `after` replaced `before`; null when nothing changed. For a caller that stores both in one transaction. */
export function openChangesWith(rt: Runtime, before: Timetable, after: Timetable): SessionChange[] | null {
  const today = berlinToday(rt.deps.clock);
  const diff = timetableChanges(before, after, { today, now: rt.deps.clock.now() });
  if (diff.kind === "baseline" || !diff.changes.length) return null;
  return mergeChanges(rt.device.sessionChanges, diff.changes, today);
}

/** What the student saw of a change: how its session is now. Another change of the same session is news again. */
const stateSeen = ({ after }: SessionChange) =>
  [after.startMinute, after.endMinute, after.room ?? "", after.gone ? "gone" : after.cancelled ? "cancelled" : ""].join(
    "|",
  );

/** The day in a change's id (`<series>|<date>|<start>`; a series' own id may hold a bar). */
const dayOf = (id: string) => id.split("|").at(-2) ?? "";

/** The student opened Änderungen and left it: the timetable's changes shown there are seen, on their other devices too. */
export async function markTimetableChangesSeen(rt: Runtime, ids: readonly string[]): Promise<void> {
  const seen = new Set(ids);
  const today = berlinToday(rt.deps.clock);
  const news = rt.device.sessionChanges.filter((change) => seen.has(change.id) && change.date >= today);
  if (news.length) {
    const seenChanges = await writeRows(rt, async (tx, at) => {
      const held = [...(await loadUserState(tx)).seenChanges].filter(([id]) => dayOf(id) >= today);
      const next = new Map([...held, ...news.map((change) => [change.id, stateSeen(change)] as const)]);
      await putUserSetting(tx, "seenChanges", Object.fromEntries(next), at, byStudent(at));
      return next;
    });
    rt.user = { ...rt.user, seenChanges };
  }
  const open = rt.device.sessionChanges.filter((change) => !seen.has(change.id) && change.date >= today);
  if (open.length !== rt.device.sessionChanges.length) await setDevice(rt, "sessionChanges", open);
}

/** The open changes of the student's timetable (`shownChanges`), from today on, without those seen on another device. */
export function openTimetableChanges(
  open: readonly SessionChange[],
  timetable: Timetable,
  today: IsoDate,
  seen: ReadonlyMap<string, string>,
): SessionChange[] {
  return shownChanges(
    open.filter((change) => change.date >= today && seen.get(change.id) !== stateSeen(change)),
    timetable,
  );
}

/**
 * An ILIAS change that rings: an edited page text or description (a changed exam rule) and a new item (an exercise, a test, a
 * link, a type the app doesn't know). A new folder or session doesn't: its files ring as "Neue Unterlagen" already, and an empty
 * one is noise. Every change still stands on Heute and in Änderungen.
 */
export function ringsInIlias(change: Pick<ChangeEntry, "kind" | "entry">): boolean {
  return change.kind !== "new" || change.entry?.kind === "item";
}

/** ILIAS's changes by module or course, as the lock screen may name them. */
export function iliasChangeCounts(
  changes: readonly ChangeEntry[],
  modules: DocumentsSnapshot["modules"],
): IliasChangeCount[] {
  const codes = new Map(modules.map((folder) => [folder.id, folder.moduleCode]));
  const counts = new Map<string, IliasChangeCount>();
  for (const change of changes) {
    const one = counts.get(change.moduleId) ?? {
      moduleCode: codes.get(change.moduleId) ?? null,
      coursePage: 0,
      text: 0,
      fresh: 0,
    };
    if (change.kind === "new") one.fresh++;
    else if (change.kind === "page" && change.entry === null) one.coursePage++;
    else one.text++;
    counts.set(change.moduleId, one);
  }
  return [...counts.values()];
}

/**
 * At the end of a refresh. The open changes the student's timetable doesn't show go (another group chosen, a course hidden, a
 * session Alma took over). Then, each behind its switch, one notification for the open changes not told yet within
 * `NOTIFY_DAYS` (a session that is over left out), and one for the changes in ILIAS this refresh found that ring (`since`: its
 * start; `ringsInIlias`). A change that rings is told for all its days (`changeGroups`), so a room change for the rest of the
 * term rings once, not again each week a further day comes within reach.
 */
export async function tellChanges(rt: Runtime, timetable: () => Timetable, since: number): Promise<void> {
  if (rings(rt, untold(rt, timetable(), since)))
    await withAnswer(rt, "changes", (permission) => settleChanges(rt, timetable(), since, permission === "granted"));
  else await settleChanges(rt, timetable(), since, false);
}

const rings = (rt: Runtime, { groups, ilias }: ReturnType<typeof untold>) =>
  rt.user.onboarded && rt.device.notificationsOn && (groups.length > 0 || ilias.length > 0);

/** The same object's next change comes at another time and rings again. */
const toldKey = (change: ChangeEntry) => `${change.id} ${change.at}`;

/** The open changes of the student's timetable, and what of them and of ILIAS's is to ring behind each one's switch. */
function untold(rt: Runtime, timetable: Timetable, since: number) {
  const now = toBerlin(rt.deps.clock.now());
  const open = openTimetableChanges(rt.device.sessionChanges, timetable, now.date, rt.user.seenChanges);
  const until = addDays(now.date, NOTIFY_DAYS - 1);
  const { timetable: sessionsOn, ilias: iliasOn } = rt.device.changeNotifications;
  const due = (c: SessionChange) => !c.told && c.date <= until && (c.date > now.date || c.after.endMinute > now.minute);
  const groups = sessionsOn
    ? changeGroups(open).filter((group) => group.ids.some((id) => open.some((c) => c.id === id && due(c))))
    : [];
  const ilias = iliasOn
    ? rt.docs.snapshot.changes.filter(
        (change) => change.at >= since && !rt.answers.iliasTold.has(toldKey(change)) && ringsInIlias(change),
      )
    : [];
  return { today: now.date, open, due, groups, ilias };
}

async function settleChanges(rt: Runtime, timetable: Timetable, since: number, granted: boolean): Promise<void> {
  const before = new Set(rt.device.sessionChanges.map((change) => change.id));
  const news = untold(rt, timetable, since);
  const { today, open, due, groups, ilias } = news;
  let told = new Set<string>();
  if (granted && rings(rt, news)) {
    if (groups.length) {
      await rt.deps.notifier.present({
        ...timetableChangesText(changeGroups(open.filter(due)), today),
        target: TIMETABLE_CHANGES_TARGET,
      });
      told = new Set(groups.flatMap((group) => group.ids));
    }
    if (ilias.length) {
      await rt.deps.notifier.present({
        ...iliasChangesText(iliasChangeCounts(ilias, rt.docs.snapshot.modules)),
        target: ILIAS_CHANGES_TARGET,
      });
      for (const change of ilias) rt.answers.iliasTold.add(toldKey(change));
    }
  }
  // Applied to the list as it is now: while this waited, the student may have left Änderungen (marking changes seen), and another
  // refresh may have added or replaced changes, which it settles itself.
  const shown = new Set(open.map((change) => change.id));
  const stored = rt.device.sessionChanges;
  const next = stored
    .filter((change) => shown.has(change.id) || !before.has(change.id))
    .map((change) => (told.has(change.id) && open.includes(change) ? { ...change, told: true } : change));
  if (next.length !== stored.length || next.some((change, i) => change !== stored[i]))
    await setDevice(rt, "sessionChanges", next);
}
