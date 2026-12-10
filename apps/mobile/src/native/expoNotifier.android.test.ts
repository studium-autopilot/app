import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { berlinToUtc } from "@studium-autopilot/core";
import { planNotifications } from "../services/notificationPlan";
import { ILIAS_CHANGES_TARGET, NEW_DOCUMENTS_TARGET, reminderTarget, TIMETABLE_CHANGES_TARGET } from "../services/notificationTarget";
import { iliasChangesText, newDocumentsText, notificationText } from "../services/notificationText";
import { event, NOW, planData } from "../services/testing/planData";
import type { ScheduledNotification } from "./notifier";

// What Android's build calls on expo-notifications: the channels it sets up and each notification it schedules or shows.
const expo = vi.hoisted(() => ({
  channels: new Map<string, Record<string, unknown>>(),
  scheduled: [] as { content: { title: string; body: string; data: Record<string, unknown> }; trigger: Record<string, unknown> }[],
  // What Android answers now, and what the student picks at the prompt.
  answer: { status: "granted", canAskAgain: true },
  onPrompt: { status: "granted", canAskAgain: true },
  prompts: 0,
}));
vi.mock("expo-notifications", () => ({
  AndroidImportance: { HIGH: 6 },
  AndroidNotificationVisibility: { PUBLIC: 1, PRIVATE: 2, SECRET: 3 },
  SchedulableTriggerInputTypes: { DATE: "date" },
  setNotificationHandler: () => undefined,
  setNotificationChannelAsync: async (id: string, channel: Record<string, unknown>) => void expo.channels.set(id, channel),
  cancelAllScheduledNotificationsAsync: async () => void expo.scheduled.splice(0),
  scheduleNotificationAsync: async (request: (typeof expo.scheduled)[number]) => void expo.scheduled.push(request),
  getPermissionsAsync: async () => expo.answer,
  requestPermissionsAsync: async () => {
    expo.prompts++;
    expo.answer = expo.onPrompt;
    return expo.answer;
  },
}));
// The device's own storage: expo-secure-store, sealed under a Keystore key and left out of every backup.
const device = vi.hoisted(() => ({ secure: new Map<string, string>(), sealedUnreadable: false }));
vi.mock("expo-secure-store", () => ({
  getItemAsync: async (key: string) => {
    if (device.sealedUnreadable) throw new Error("Could not decrypt the value");
    return device.secure.get(key) ?? null;
  },
  setItemAsync: async (key: string, value: string) => void device.secure.set(key, value),
}));

const { CHANNELS, createExpoNotifier: create } = await import("./expoNotifier.android");

/** The app's native part that builds each notification Android posts (withLockScreenNotifications.js installs it). */
const PRESENTATION = new URL("../../plugins/android/notifications/LockScreenPresentation.kt", import.meta.url);
/** What a tap on one opens. */
const TAP = new URL("../../plugins/android/notifications/NotificationTap.kt", import.meta.url);
const withoutComments = (kotlin: string) => kotlin.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");

/** The "asked" mark in memory, as the device keeps it across starts. */
const memoryMark = (asked = false) => ({ read: async () => asked, set: async () => void (asked = true) });
const createExpoNotifier = (mark = memoryMark()) => create(mark);

// Long, real-looking titles: a course's, a sheet's with its password, the student's own, a central one, an exam's room.
const COURSE = "Seminar Unternehmensbewertung und Kapitalmarkttheorie (Prof. Dr. Muster, Gruppe 3)";
const SHEET = "Übungsblatt 4: Lineare Regression Passwort: geheim123";
const OWN = "Hausarbeit Makroökonomik II: Geld- und Fiskalpolitik in der Währungsunion";
const CENTRAL = "Rückmeldung zum Sommersemester 2027 und Zahlung des Semesterbeitrags";
const ROOM = "Hörsaal 21, Neue Aula";
const EVENTS = [
  event({ id: "ilias:exc/9001/submission/abc/2026-11-11", source: "ilias", title: SHEET, category: "deadline", start: "2026-11-11", startMinute: 720, moduleCode: "S100" }),
  event({ id: "own:hausarbeit", source: "own", title: OWN, category: "deadline", start: "2026-11-20", startMinute: 720, moduleCode: "S100" }),
  event({ id: "own:klausur", source: "own", title: OWN, category: "exam", start: "2026-11-30", startMinute: 600, place: ROOM, moduleCode: "S100" }),
  event({ id: "central:rueckmeldung", source: "central", title: CENTRAL, category: "deadline", start: "2026-11-16", registration: { kind: "exam", from: "2026-11-16", until: "2026-11-27" } }),
  event({
    id: "central:seminar-anmeldung",
    source: "central",
    title: COURSE,
    category: "deadline",
    start: "2026-11-18",
    moduleCode: "S100",
    course: { semester: "WS 2026/27", kind: "seminar" },
    registration: { kind: "course", from: "2026-11-18", until: "2026-11-25" },
  }),
];

const planned = (): ScheduledNotification[] =>
  planNotifications(planData(EVENTS), "2026-11-09", NOW).map((p) => ({ id: p.id, at: p.at, ...notificationText(p), target: reminderTarget(p.event.id) }));

beforeEach(() => {
  expo.channels.clear();
  expo.scheduled.splice(0);
  expo.answer = { status: "granted", canAskAgain: true };
  expo.onPrompt = { status: "granted", canAskAgain: true };
  expo.prompts = 0;
  device.secure.clear();
  device.sealedUnreadable = false;
});

describe("Android's permission (13 and later)", () => {
  it("reads undetermined until the app asked, though expo calls it denied, so the app asks when iOS does", async () => {
    // Never asked: notifications are off, and expo says denied.
    expo.answer = { status: "denied", canAskAgain: true };
    const mark = memoryMark();
    expect(await createExpoNotifier(mark).permission()).toBe("undetermined");
  });

  it("reads a refusal at the prompt as denied from then on, also after a restart, and never asks again by itself", async () => {
    expo.answer = { status: "denied", canAskAgain: true };
    expo.onPrompt = { status: "denied", canAskAgain: true };
    const mark = memoryMark();
    expect(await createExpoNotifier(mark).request()).toBe("denied");
    expect(expo.prompts).toBe(1);
    expect(await createExpoNotifier(mark).permission()).toBe("denied");
  });

  it("reads an allowed prompt as granted, and denied once Android won't show the prompt when the app asks", async () => {
    expo.answer = { status: "denied", canAskAgain: true };
    expo.onPrompt = { status: "granted", canAskAgain: true };
    expect(await createExpoNotifier().request()).toBe("granted");
    // Off in Android's settings: the prompt doesn't show, and the answer is denied at once.
    expo.answer = { status: "denied", canAskAgain: false };
    expo.onPrompt = { status: "denied", canAskAgain: false };
    const mark = memoryMark();
    expect(await createExpoNotifier(mark).request()).toBe("denied");
    expect(await createExpoNotifier(mark).permission()).toBe("denied");
  });

  // A8-3: dismissing Android's prompt with Back is no refusal, but expo stores it as blocked, and that record goes into the
  // backup. Restored after a reinstall or onto a new device, Mitteilungen showed "In den Android-Einstellungen ausgeschaltet"
  // though Android would still show its prompt there and the app had never asked.
  it("reads undetermined while the app hasn't asked on this install, also when expo's restored record says blocked", async () => {
    expo.answer = { status: "denied", canAskAgain: false };
    const mark = memoryMark();
    expect(await createExpoNotifier(mark).permission()).toBe("undetermined");
    expo.onPrompt = { status: "granted", canAskAgain: true };
    expect(await createExpoNotifier(mark).request()).toBe("granted");
    expect(expo.prompts).toBe(1);
  });

  // A backup restored onto another device, or onto this one after a reinstall, brings no permission along: there it starts unasked.
  it("keeps the asked mark where no backup takes it, so a restore never reads as refused", async () => {
    expo.answer = { status: "denied", canAskAgain: true };
    expo.onPrompt = { status: "denied", canAskAgain: true };
    expect(await create().request()).toBe("denied");
    expect(await create().permission()).toBe("denied");
    expect([...device.secure.keys()]).toEqual(["notifications.asked"]);
    // The restore: the app's files may come along, expo-secure-store's store doesn't.
    device.secure.clear();
    expect(await create().permission()).toBe("undetermined");
  });

  it("reads a sealed mark it can't open, as a copy on another device would be, as never asked", async () => {
    expo.answer = { status: "denied", canAskAgain: true };
    device.secure.set("notifications.asked", "1");
    device.sealedUnreadable = true;
    expect(await create().permission()).toBe("undetermined");
  });
});

describe("Android's lock screen (rule 10)", () => {
  // Android ignores the channel's lock-screen setting from an app (the notification's own SECRET decides, LockScreenPresentation.kt),
  // but the app asks for it, for any version that honours it.
  it("asks every channel to be secret, silent and a banner, one per switch of Einstellungen › Mitteilungen", async () => {
    await createExpoNotifier().replaceScheduled([]);
    expect([...expo.channels.keys()].sort()).toEqual(["dates", "documents", "ilias", "timetable"]);
    for (const [id, channel] of expo.channels) {
      expect(channel, id).toMatchObject({ lockscreenVisibility: 3, importance: 6, sound: null, enableVibrate: false, name: CHANNELS[id as keyof typeof CHANNELS].name });
    }
  });

  // Android's default lock-screen setting shows a private notification whole, and its public version only when the student hides
  // sensitive content: only secret keeps every title, room and body off a secure lock screen under both. What a posted
  // notification looks like: the emulator run in the notifications feature file.
  it("makes every notification it posts secret, with no public version that a lock screen could show", () => {
    const code = withoutComments(readFileSync(PRESENTATION, "utf8"));
    // Right after expo builds it, on a line of its own: under a condition it would hold for some notifications only.
    expect(code).toMatch(
      /\n\s*val built = super\.createNotification\(notification, notificationBehavior\)\n\s*built\.visibility = android\.app\.Notification\.VISIBILITY_SECRET\n/,
    );
    expect(code).not.toMatch(/VISIBILITY_(PRIVATE|PUBLIC)|publicVersion|setVisibility/);
  });

  it("hands the native part only the page a tap opens, no text of its own for the lock screen", async () => {
    const notifier = createExpoNotifier();
    await notifier.replaceScheduled(planned());
    await notifier.present({ ...newDocumentsText([{ moduleCode: "S100", newDocuments: 2, newVersions: 0 }]), target: NEW_DOCUMENTS_TARGET });
    await notifier.present({ ...iliasChangesText([{ moduleCode: "S100", coursePage: 1, text: 2, fresh: 0 }]), target: ILIAS_CHANGES_TARGET });
    expect(expo.scheduled.length).toBeGreaterThan(2);
    for (const { content } of expo.scheduled) {
      // No `group` either: expo's summary of a group is built outside the app's native part, not secret, and lists the titles.
      expect(Object.keys(content).sort()).toEqual(["body", "data", "title"]);
      expect(Object.keys(content.data)).toEqual(["route"]);
    }
    expect(expo.scheduled.slice(-2).map((n) => n.trigger)).toEqual([{ channelId: "documents" }, { channelId: "ilias" }]);
  });
});

describe("a tap on an Android notification", () => {
  // A cleared task made Android recreate the activity inside the running JavaScript: a second root beside the old one, whose
  // teardown unbound the router, so 2 of 6 taps with the app open left a white screen (A8-1), and every one threw away the page
  // the student was on, a half-written mail too (A8-2). As a plain link, a running app pushes the page over it.
  it("opens its page as a link from outside does, in the app's task as it is, never a cleared or new one", () => {
    const code = withoutComments(readFileSync(TAP, "utf8"));
    expect(code).toMatch(/Intent\(Intent\.ACTION_VIEW, Uri\.parse\("\$APP_SCHEME:\/\$route"\)\)/);
    expect(code.match(/FLAG_ACTIVITY_\w+/g)).toEqual(["FLAG_ACTIVITY_NEW_TASK"]);
    expect(code).not.toMatch(/\bflags\s*=|setFlags|FLAG_ACTIVITY_CLEAR_TASK|0x8000|32768/);
  });
});

describe("Android's reminders", () => {
  it("schedules each at its planned instant in its channel, with the page a tap opens", async () => {
    const list = planned();
    await createExpoNotifier().replaceScheduled(list);
    const first = expo.scheduled[0];
    expect(first?.trigger).toEqual({ type: "date", date: berlinToUtc("2026-11-10", 18 * 60), channelId: "dates" });
    expect(first?.content.data.route).toBe("/termine/ilias%3Aexc%2F9001%2Fsubmission%2Fabc%2F2026-11-11");
    expect(expo.scheduled.map((n) => n.trigger.date)).toEqual(list.map((n) => n.at));
  });

  it("files timetable changes under their own channel and opens Änderungen", async () => {
    await createExpoNotifier().present({ title: "Fällt aus", body: "B180 Vorlesung fällt morgen aus", target: TIMETABLE_CHANGES_TARGET });
    expect(expo.scheduled[0]).toMatchObject({ trigger: { channelId: "timetable" }, content: { data: { route: "/aenderungen" } } });
  });
});
