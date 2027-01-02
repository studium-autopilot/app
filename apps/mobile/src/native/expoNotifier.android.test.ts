import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { planNotifications } from "../services/notificationPlan";
import { ILIAS_CHANGES_TARGET, NEW_DOCUMENTS_TARGET, reminderTarget } from "../services/notificationTarget";
import { iliasChangesText, newDocumentsText, notificationText } from "../services/notificationText";
import { event, NOW, planData } from "../services/testing/planData";
import type { ScheduledNotification } from "./notifier";

const expo = vi.hoisted(() => ({
  channels: new Map<string, Record<string, unknown>>(),
  scheduled: [] as {
    content: { title: string; body: string; data: Record<string, unknown> };
    trigger: Record<string, unknown>;
  }[],
  exact: false,
  asked: 0,
}));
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
  cancelAllScheduledNotificationsAsync: async () => void expo.scheduled.splice(0),
  scheduleNotificationAsync: async (request: (typeof expo.scheduled)[number]) => void expo.scheduled.push(request),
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
});

describe("Android's lock screen (rule 10)", () => {
  it("asks every channel to be secret, silent and a banner", async () => {
    await createExpoNotifier().replaceScheduled([]);
    expect([...expo.channels.keys()].sort()).toEqual(["dates", "documents", "ilias", "timetable"]);
    for (const [id, channel] of expo.channels) {
      expect(channel, id).toMatchObject({
        lockscreenVisibility: 3,
        importance: 6,
        sound: null,
        enableVibrate: false,
        name: CHANNELS[id as keyof typeof CHANNELS].name,
      });
    }
  });

  it("makes every notification it posts secret, with no public version that a lock screen could show", () => {
    const code = withoutComments(readFileSync(PRESENTATION, "utf8"));
    expect(code).toMatch(
      /\n\s*val built = super\.createNotification\(notification, notificationBehavior\)\n\s*built\.visibility = android\.app\.Notification\.VISIBILITY_SECRET\n/,
    );
    expect(code).not.toMatch(/VISIBILITY_(PRIVATE|PUBLIC)|publicVersion|setVisibility/);
  });

  it("hands the native part only the page a tap opens, no text of its own for the lock screen", async () => {
    const notifier = createExpoNotifier();
    await notifier.replaceScheduled(planned());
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
    }
    expect(expo.scheduled.slice(-2).map((n) => n.trigger)).toEqual([
      { channelId: "documents" },
      { channelId: "ilias" },
    ]);
  });
});
