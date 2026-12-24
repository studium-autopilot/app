import { describe, expect, it, onTestFinished, vi } from "vitest";
import { CENTRAL_READER_VERSION, type Timetable } from "@studium-autopilot/core";
import type { SyncReport } from "@studium-autopilot/uni";
import { DEVICE_DEFAULTS } from "../data/deviceRepo";
import { recordingNotifier } from "../native/testing/recordingNotifier";
import { tellChanges } from "./changes";
import { ANSWER_WAIT_MS, openAnswers } from "./notificationAnswer";
import { notifyNewDocuments, tellDateChanges } from "./notifications";
import type { Runtime } from "./runtime";
import { event, NOW, planData } from "./testing/planData";

const none: Timetable = { sessions: [], series: [] } as unknown as Timetable;
const examOn = (start: string) =>
  planData([
    event({ id: `central:${start}`, source: "central", title: "Klausur", category: "exam", start, moduleCode: "S100" }),
  ]);

/** What the notifications of a refresh read, on a phone that allows them but doesn't answer yet. */
function silentPhone() {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  onTestFinished(() => void vi.useRealTimers());
  const phone = recordingNotifier("granted");
  phone.fallSilent();
  const change = (at: number) => ({ kind: "page", at, moduleId: "module:B110", entry: null });
  const rt = {
    deps: { notifier: phone.notifier, clock: { now: () => NOW } },
    db: { run: async () => undefined },
    device: { ...DEVICE_DEFAULTS, notificationsOn: true },
    user: { onboarded: true },
    reference: { checksums: { "termine.json": "1" } },
    docs: { snapshot: { changes: [change(NOW)], modules: [{ id: "module:B110", moduleCode: "B110" }] } },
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
    await after(
      ANSWER_WAIT_MS,
      tellChanges(rt, () => none, NOW - 1000),
    );
    await after(
      ANSWER_WAIT_MS,
      tellChanges(rt, () => none, NOW - 500),
    );
    expect(phone.presented).toEqual([]);
    phone.answer("granted");
    await vi.advanceTimersByTimeAsync(0);
    expect(phone.presented).toHaveLength(1);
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
