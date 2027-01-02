import { readdirSync, readFileSync } from "node:fs";
import { changeGroups } from "@studium-autopilot/core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { planNotifications } from "../services/notificationPlan";
import {
  ILIAS_CHANGES_TARGET,
  NEW_DOCUMENTS_TARGET,
  reminderTarget,
  TIMETABLE_CHANGES_TARGET,
} from "../services/notificationTarget";
import {
  iliasChangesText,
  newDocumentsText,
  notificationText,
  timetableChangesText,
} from "../services/notificationText";
import { event, NOW, planData } from "../services/testing/planData";
import type { ScheduledNotification } from "./notifier";

const expo = vi.hoisted(() => ({
  channels: new Map<string, Record<string, unknown>>(),
  scheduled: [] as {
    identifier?: string;
    content: { title: string; body: string; data: Record<string, unknown> };
    trigger: Record<string, unknown>;
  }[],
  exact: false,
  asked: 0,
  /** What the app changed about its alarms, in order; after this many changes Android ends the app and nothing later arrives. */
  changes: [] as string[],
  endsAfter: Infinity,
}));
const change = (name: string, run: () => void): Promise<void> => {
  if (expo.changes.length >= expo.endsAfter) return new Promise(() => undefined);
  expo.changes.push(name);
  run();
  return Promise.resolve();
};
const drop = (id: string | undefined) => {
  const at = expo.scheduled.findIndex((one) => one.identifier !== undefined && one.identifier === id);
  if (at >= 0) expo.scheduled.splice(at, 1);
};
const platform = vi.hoisted(() => ({ OS: "android", Version: 35 }));
vi.mock("react-native", () => ({ Platform: platform }));
vi.mock("expo-notifications", () => ({
  getExactAlarmPermissionsAsync: async () => ({ granted: expo.exact }),
  requestExactAlarmPermissionsAsync: async () => void expo.asked++,
  AndroidImportance: { HIGH: 6 },
  AndroidNotificationVisibility: { PUBLIC: 1, PRIVATE: 2, SECRET: 3 },
  SchedulableTriggerInputTypes: { DATE: "date" },
  setNotificationHandler: () => undefined,
  setNotificationChannelAsync: async (id: string, channel: Record<string, unknown>) =>
    void expo.channels.set(id, channel),
  // A date comes back as `value`, as expo's Android part writes it.
  getAllScheduledNotificationsAsync: async () =>
    expo.scheduled.map((one) => ({ ...one, trigger: { type: "date", value: one.trigger.date } })),
  cancelAllScheduledNotificationsAsync: () => change("remove all", () => void expo.scheduled.splice(0)),
  cancelScheduledNotificationAsync: (id: string) => change(`remove ${id}`, () => drop(id)),
  // Android keeps one alarm per id: setting it again replaces it.
  scheduleNotificationAsync: (request: (typeof expo.scheduled)[number]) =>
    change(`set ${request.identifier}`, () => {
      drop(request.identifier);
      expo.scheduled.push(request);
    }),
  getPermissionsAsync: async () => ({ status: "granted", canAskAgain: true }),
  requestPermissionsAsync: async () => ({ status: "granted", canAskAgain: true }),
}));
vi.mock("expo-secure-store", () => ({ getItemAsync: async () => null, setItemAsync: async () => undefined }));

const { CHANNELS, createExpoNotifier: create } = await import("./expoNotifier.android");

const PRESENTATION = new URL("../../plugins/android/notifications/LockScreenPresentation.kt", import.meta.url);
const withoutComments = (kotlin: string) => kotlin.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
const createExpoNotifier = () => create({ read: async () => false, set: async () => undefined });

const EVENTS = [
  event({
    id: "ilias:exc/9001/submission/abc/2026-11-11",
    source: "ilias",
    title: "Übungsblatt 4 Passwort: geheim123",
    category: "deadline",
    start: "2026-11-11",
    startMinute: 720,
    moduleCode: "S100",
  }),
  event({
    id: "own:klausur",
    source: "own",
    title: "Klausur",
    category: "exam",
    start: "2026-11-30",
    startMinute: 600,
    place: "HS 21",
    moduleCode: "S100",
  }),
];
const slot = (room: string) => ({ startMinute: 600, endMinute: 690, room, cancelled: false });
const MOVED = {
  ...{ id: "alma|vl|2026-11-12|600", seriesId: "alma|vl", date: "2026-11-12", moduleCode: "S100", at: 1, told: false },
  ...{ courseKind: "lecture" as const, kind: "moved" as const, room: true, time: false },
  ...{ before: slot("HS 1"), after: slot("HS 21") },
};
const planned = (): ScheduledNotification[] =>
  planNotifications(planData(EVENTS), "2026-11-09", NOW).map((p) => ({
    id: p.id,
    at: p.at,
    ...notificationText(p),
    target: reminderTarget(p.event.id),
  }));

beforeEach(() => {
  expo.channels.clear();
  expo.scheduled.splice(0);
  expo.changes.splice(0);
  expo.endsAfter = Infinity;
});

describe("Android's lock screen (rule 10)", () => {
  it("asks every channel to leave the lock screen to the student, and to be silent and a banner", async () => {
    await createExpoNotifier().replaceScheduled([]);
    expect([...expo.channels.keys()].sort()).toEqual(["dates", "documents", "ilias", "timetable"]);
    for (const [id, channel] of expo.channels) {
      expect(channel, id).toMatchObject({
        lockscreenVisibility: 2,
        importance: 6,
        sound: null,
        enableVibrate: false,
        name: CHANNELS[id as keyof typeof CHANNELS].name,
      });
    }
  });

  it("makes every notification it posts private, so that a student who hides sensitive content there sees none of its words", () => {
    const code = withoutComments(readFileSync(PRESENTATION, "utf8"));
    expect(code).toMatch(
      /\n\s*val built = super\.createNotification\(notification, notificationBehavior\)\n\s*built\.visibility = android\.app\.Notification\.VISIBILITY_PRIVATE\n/,
    );
    expect(code).not.toMatch(/VISIBILITY_(SECRET|PUBLIC)|publicVersion|setVisibility/);
  });

  it("posts only words made for it: no title of a course, an assignment or an exam's room, and no text of its own", async () => {
    const notifier = createExpoNotifier();
    await notifier.replaceScheduled(planned());
    expect(expo.scheduled.map(({ content }) => content.body)).toContain("Abgabe 4 in S100 morgen, 12:00");
    await notifier.present({
      ...timetableChangesText(changeGroups([MOVED]), "2026-11-09"),
      target: TIMETABLE_CHANGES_TARGET,
    });
    await notifier.present({
      ...newDocumentsText([{ moduleCode: "S100", newDocuments: 2, newVersions: 0 }]),
      target: NEW_DOCUMENTS_TARGET,
    });
    await notifier.present({
      ...iliasChangesText([{ moduleCode: "S100", coursePage: 1, text: 2, fresh: 0 }]),
      target: ILIAS_CHANGES_TARGET,
    });
    expect(expo.scheduled.length).toBeGreaterThan(2);
    for (const { content } of expo.scheduled) {
      expect(Object.keys(content).sort()).toEqual(["body", "data", "title"]);
      expect(Object.keys(content.data)).toEqual(["route"]);
      expect(`${content.title} ${content.body}`).not.toMatch(/Übungsblatt|geheim|HS 21/);
    }
    expect(expo.scheduled.slice(-2).map((n) => n.trigger)).toEqual([
      { channelId: "documents" },
      { channelId: "ilias" },
    ]);
  });
});

it("no notification gets its words anywhere but in notificationText.ts, which writes them for the lock screen", () => {
  const src = new URL("../", import.meta.url);
  const calls = readdirSync(src, { recursive: true, encoding: "utf8" })
    .filter((file) => /\.tsx?$/.test(file) && !/\.test\.|testing/.test(file))
    .flatMap((file) =>
      readFileSync(new URL(file, src), "utf8")
        .split(/notifier\.(?:present|replaceScheduled)\(/)
        .slice(1),
    )
    .map((rest) => rest.slice(0, rest.indexOf(";")))
    .filter((call) => !call.startsWith("[]"));
  expect(calls).toHaveLength(5);
  for (const call of calls) {
    expect(call).toMatch(/\.\.\.\w+Text\(/);
    expect(call).not.toMatch(/\b(?:title|body)\b/);
  }
});

it("says whether reminders ring on time, which Android asks about from version 12 on", async () => {
  const { punctual } = createExpoNotifier();
  expect(await punctual?.allowed()).toBe(false);
  await punctual?.open();
  expect(expo.asked).toBe(1);
  expo.exact = true;
  expect(await punctual?.allowed()).toBe(true);
  platform.Version = 30;
  expect(await punctual?.allowed()).toBeNull();
});

describe("a new plan of the reminders", () => {
  const LATER = Date.now() + 86_400_000;
  const plan = (...ids: string[]): ScheduledNotification[] =>
    ids.map((id) => ({ id, at: LATER, title: "Frist morgen", body: `${id} morgen`, target: reminderTarget(id) }));
  const pending = () => expo.scheduled.map((one) => one.identifier).sort();

  it("sets every reminder again in place, so that exact alarms count once allowed, and removes last", async () => {
    await createExpoNotifier().replaceScheduled(plan("a", "b", "old"));
    expo.changes.splice(0);
    await createExpoNotifier().replaceScheduled(plan("a", "b", "new"));
    expect(expo.changes).toEqual(["set a", "set b", "set new", "remove old"]);
    expect(pending()).toEqual(["a", "b", "new"]);
  });

  it("leaves the student every reminder both plans share, wherever Android ends the app", async () => {
    for (let changes = 0; changes <= 4; changes++) {
      expo.endsAfter = Infinity;
      await createExpoNotifier().replaceScheduled(plan("a", "b", "old"));
      expo.changes.splice(0);
      expo.endsAfter = changes;
      void createExpoNotifier().replaceScheduled(plan("a", "b", "new"));
      await vi.waitFor(() => expect(expo.changes).toHaveLength(changes));
      expect(pending(), `after ${changes} changes`).toEqual(expect.arrayContaining(["a", "b"]));
    }
  });

  it("keeps a reminder that is due but that Android, without exact alarms, has not rung yet", async () => {
    const [late] = plan("late").map((one) => ({ ...one, at: Date.now() - 300_000 }));
    await createExpoNotifier().replaceScheduled([...(late ? [late] : []), ...plan("old")]);
    await createExpoNotifier().replaceScheduled(plan("new"));
    expect(pending()).toEqual(["late", "new"]);
  });

  it("clears everything when the student switches reminders off", async () => {
    await createExpoNotifier().replaceScheduled(plan("a", "b"));
    await createExpoNotifier().replaceScheduled([]);
    expect(pending()).toEqual([]);
  });
});
