import { describe, expect, it, onTestFinished, vi } from "vitest";
import { CENTRAL_READER_VERSION, type SessionChange, type Timetable } from "@studium-autopilot/core";
import type { SyncReport } from "@studium-autopilot/uni";
import { DEVICE_DEFAULTS } from "../data/deviceRepo";
import { recordingNotifier } from "../native/testing/recordingNotifier";
import { iliasChangeCounts, tellChanges } from "./changes";
import { ANSWER_WAIT_MS, HAND_OVER_MS, openAnswers } from "./notificationAnswer";
import { iliasChangesText } from "./notificationText";
import { notifyNewDocuments, tellDateChanges } from "./notifications";
import type { ChangeEntry } from "../state/documents";
import type { Runtime } from "./runtime";
import { event, NOW, planData } from "./testing/planData";

const none: Timetable = { sessions: [], series: [] } as unknown as Timetable;
const examOn = (start: string) =>
  planData([
    event({ id: `central:${start}`, source: "central", title: "Klausur", category: "exam", start, moduleCode: "S100" }),
  ]);

const coursePage = (at: number) =>
  ({ id: `page:${at}`, kind: "page", at, moduleId: "module:B110", entry: null }) as ChangeEntry;

/** What the notifications of a refresh read, on a phone that allows them but doesn't answer yet. */
function silentPhone() {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  onTestFinished(() => void vi.useRealTimers());
  const phone = recordingNotifier("granted");
  phone.fallSilent();
  const rt = {
    deps: { notifier: phone.notifier, clock: { now: () => NOW } },
    db: { run: async () => undefined },
    device: { ...DEVICE_DEFAULTS, notificationsOn: true },
    user: { onboarded: true, seenChanges: new Set() },
    reference: { checksums: { "termine.json": "1" } },
    docs: { snapshot: { changes: [coursePage(NOW - 750)], modules: [{ id: "module:B110", moduleCode: "B110" }] } },
    notifications: "on",
    answers: openAnswers(),
    changed: () => undefined,
  } as unknown as Runtime;
  const after = async (ms: number, work: Promise<unknown>) => {
    await vi.advanceTimersByTimeAsync(ms);
    await work;
  };
  return { phone, rt, after };
}

const titles = (phone: ReturnType<typeof recordingNotifier>) => phone.presented.map((n) => n.title);

describe("what a refresh tells while the system is silent", () => {
  it("tells ILIAS's changes once when the answer comes, also after two refreshes", async () => {
    const { phone, rt, after } = silentPhone();
    const { modules } = rt.docs.snapshot;
    const changes = [coursePage(NOW - 750), { ...coursePage(NOW - 250), moduleId: "module:B120" }];
    await after(
      ANSWER_WAIT_MS,
      tellChanges(rt, () => none, NOW - 1000),
    );
    // The second refresh finds a change of its own.
    rt.docs.snapshot = { ...rt.docs.snapshot, changes };
    await after(
      ANSWER_WAIT_MS,
      tellChanges(rt, () => none, NOW - 500),
    );
    expect(phone.presented).toEqual([]);
    phone.answer("granted");
    await vi.advanceTimersByTimeAsync(0);
    expect(phone.presented).toMatchObject([iliasChangesText(iliasChangeCounts(changes, modules))]);
  });

  it("tells a moved exam and the new documents late, and nothing once the answer is no", async () => {
    for (const answer of ["granted", "denied"] as const) {
      const { phone, rt, after } = silentPhone();
      const marks = [{ key: "exam|main|central|klausur", from: "2026-11-30", until: "2026-11-30" }];
      rt.device = { ...rt.device, remindedDates: { reader: CENTRAL_READER_VERSION, marks } };
      const report = { folders: [{ moduleCode: "B110", newDocuments: 2, newVersions: 0 }] } as unknown as SyncReport;
      await after(ANSWER_WAIT_MS, notifyNewDocuments(rt, report));
      await after(
        ANSWER_WAIT_MS,
        tellDateChanges(rt, () => examOn("2026-12-02")),
      );
      expect(phone.presented).toEqual([]);
      phone.answer(answer);
      await vi.advanceTimersByTimeAsync(0);
      expect(titles(phone)).toEqual(answer === "granted" ? ["Neue Unterlagen", "Prüfung verschoben"] : []);
      // Refused, the marks stay: the move rings at the first refresh after they are allowed.
      expect(rt.device.remindedDates?.marks === marks).toBe(answer === "denied");
    }
  });

  it("leaves new documents out when their switch went off before the answer", async () => {
    const { phone, rt, after } = silentPhone();
    const report = { folders: [{ moduleCode: "B110", newDocuments: 2, newVersions: 0 }] } as unknown as SyncReport;
    await after(ANSWER_WAIT_MS, notifyNewDocuments(rt, report));
    rt.device = { ...rt.device, changeNotifications: { ...rt.device.changeNotifications, documents: false } };
    phone.answer("granted");
    await vi.advanceTimersByTimeAsync(0);
    expect(phone.presented).toEqual([]);
  });

  it("tells nothing twice when a refresh ends while the late notifications go out", async () => {
    const { phone, rt, after } = silentPhone();
    const marks = [{ key: "exam|main|central|klausur", from: "2026-11-30", until: "2026-11-30" }];
    rt.device = { ...rt.device, remindedDates: { reader: CENTRAL_READER_VERSION, marks } };
    const tell = (since: number) =>
      Promise.all([tellDateChanges(rt, () => examOn("2026-12-02")), tellChanges(rt, () => none, since)]);
    await after(ANSWER_WAIT_MS, tell(NOW - 1000));
    // iOS takes its time over each notification.
    const { present } = phone.notifier;
    phone.notifier.present = async (n) => {
      await new Promise((resolve) => setTimeout(resolve, 100));
      await present(n);
    };
    phone.answer("granted");
    await vi.advanceTimersByTimeAsync(50);
    await after(1000, tell(NOW - 900));
    expect(titles(phone).sort()).toEqual(["Prüfung verschoben", "Änderung in ILIAS"]);
  });

  it("tells an older change after a later refresh told its own", async () => {
    const { phone, rt, after } = silentPhone();
    const report = { folders: [{ moduleCode: "B110", newDocuments: 2, newVersions: 0 }] } as unknown as SyncReport;
    await after(ANSWER_WAIT_MS, notifyNewDocuments(rt, report));
    await after(
      ANSWER_WAIT_MS,
      tellChanges(rt, () => none, NOW - 1000),
    );
    // The new documents go out first and take their time; meanwhile a refresh finds a change of its own.
    const { present } = phone.notifier;
    phone.notifier.present = async (n) => {
      if (n.title === "Neue Unterlagen") await new Promise((resolve) => setTimeout(resolve, 100));
      await present(n);
    };
    phone.answer("granted");
    await vi.advanceTimersByTimeAsync(50);
    const later = { ...coursePage(NOW - 250), moduleId: "module:B120" };
    rt.docs.snapshot = { ...rt.docs.snapshot, changes: [coursePage(NOW - 750), later] };
    await after(
      0,
      tellChanges(rt, () => none, NOW - 500),
    );
    await vi.advanceTimersByTimeAsync(100);
    const { modules } = rt.docs.snapshot;
    expect(phone.presented).toMatchObject([
      iliasChangesText(iliasChangeCounts([later], modules)),
      { title: "Neue Unterlagen" },
      iliasChangesText(iliasChangeCounts([coursePage(NOW - 750)], modules)),
    ]);
  });

  it("leaves untold what is found or changes again while the notification goes out", async () => {
    const { phone, rt, after } = silentPhone();
    phone.answer("granted");
    const slot = { startMinute: 600, endMinute: 720, cancelled: false };
    const cancelled = (date: string) =>
      ({
        ...{ id: `s|${date}|600`, seriesId: "s", date, courseKind: "lecture", at: NOW, told: false },
        ...{ kind: "cancelled", before: slot, after: { ...slot, cancelled: true, gone: true } },
      }) as SessionChange;
    const timetable = { sessions: [{ seriesId: "s", date: "2026-11-30" }], series: [] } as unknown as Timetable;
    rt.docs.snapshot = { ...rt.docs.snapshot, changes: [] };
    rt.device = { ...rt.device, sessionChanges: [cancelled("2026-11-10"), cancelled("2026-11-11")] };
    const { present } = phone.notifier;
    phone.notifier.present = async (n) => {
      const [first] = rt.device.sessionChanges;
      rt.device = { ...rt.device, sessionChanges: [first!, cancelled("2026-11-11"), cancelled("2026-11-17")] };
      await present(n);
    };
    await after(
      0,
      tellChanges(rt, () => timetable, NOW),
    );
    expect(titles(phone)).toEqual(["Fällt aus"]);
    expect(rt.device.sessionChanges.map(({ date, told }) => ({ date, told }))).toEqual([
      { date: "2026-11-10", told: true },
      { date: "2026-11-11", told: false },
      { date: "2026-11-17", told: false },
    ]);
  });

  it("ends the refresh when a notification hangs, and tells the move again if it never went out", async () => {
    const { phone, rt, after } = silentPhone();
    const marks = [{ key: "exam|main|central|klausur", from: "2026-11-30", until: "2026-11-30" }];
    rt.device = { ...rt.device, remindedDates: { reader: CENTRAL_READER_VERSION, marks } };
    phone.answer("granted");
    const { present } = phone.notifier;
    phone.notifier.present = () => new Promise((_, reject) => setTimeout(reject, 2 * HAND_OVER_MS));
    await after(
      HAND_OVER_MS,
      tellDateChanges(rt, () => examOn("2026-12-02")),
    );
    await vi.advanceTimersByTimeAsync(HAND_OVER_MS);
    phone.notifier.present = present;
    await after(
      0,
      tellDateChanges(rt, () => examOn("2026-12-02")),
    );
    expect(titles(phone)).toEqual(["Prüfung verschoben"]);
  });

  it("keeps what waits for the answer when a later question fails", async () => {
    const { phone, rt, after } = silentPhone();
    await after(
      ANSWER_WAIT_MS,
      tellChanges(rt, () => none, NOW - 1000),
    );
    const { permission } = phone.notifier;
    phone.notifier.permission = () => Promise.reject(new Error("no service"));
    await expect(tellChanges(rt, () => none, NOW - 800)).rejects.toThrow("no service");
    phone.notifier.permission = permission;
    phone.answer("granted");
    await vi.advanceTimersByTimeAsync(0);
    expect(phone.presented).toHaveLength(1);
  });

  it("waits only a moment for each once the system has been silent", async () => {
    const { rt, after } = silentPhone();
    await after(
      ANSWER_WAIT_MS,
      tellDateChanges(rt, () => examOn("2026-12-02")),
    );
    await after(
      ANSWER_WAIT_MS / 10,
      tellChanges(rt, () => none, NOW - 1000),
    );
    expect([...rt.answers.kept.keys()]).toEqual(["dates", "changes"]);
  });
});
