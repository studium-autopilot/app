import { describe, expect, it } from "vitest";
import { berlinToUtc, bundledCatalog, CENTRAL_READER_VERSION, publishedCalendar, type StudyData, type StudyEvent } from "@studium-autopilot/core";
import { DEVICE_DEFAULTS } from "../data/deviceRepo";
import type { NotificationPermission } from "../native/notifier";
import { recordingNotifier } from "../native/testing/recordingNotifier";
import { tellDateChanges } from "./notifications";
import type { Runtime } from "./runtime";

const klausur = (start: string): StudyEvent => ({
  id: `central:${start}-klausur-b110`,
  source: "central",
  topic: "required",
  title: "Klausur B110 BWL",
  category: "exam",
  start,
  startMinute: 600,
  moduleCode: "B110",
  optional: false,
  estimated: false,
  resit: false,
  interimTest: false,
  cancelled: false,
});

const study = (events: StudyEvent[]): StudyData => ({
  catalog: bundledCatalog(),
  calendar: publishedCalendar(),
  profile: { studyStart: "WS 2026/27", track: "economics", leaveSemesters: [] },
  modules: [],
  events,
  eventStates: [],
  courses: [],
});

/** Just what `tellDateChanges` reads and writes. */
function runtime(permission: NotificationPermission = "granted") {
  const notifications = recordingNotifier(permission);
  const rt = {
    deps: { notifier: notifications.notifier, clock: { now: () => berlinToUtc("2026-11-22", 600) } },
    db: { run: async () => undefined },
    user: { onboarded: true },
    reference: { checksums: { "termine.json": "abc" } },
    device: { ...DEVICE_DEFAULTS },
  } as unknown as Runtime;
  return { rt, notifications };
}

describe("tellDateChanges", () => {
  it("rings a mandatory date a refresh moved, once, after a first read that only sets the baseline", async () => {
    const { rt, notifications } = runtime();
    await tellDateChanges(rt, study([klausur("2027-02-06")]));
    expect(notifications.presented).toEqual([]);
    expect(rt.device.remindedDates?.reader).toBe(CENTRAL_READER_VERSION);
    await tellDateChanges(rt, study([klausur("2027-02-08")]));
    await tellDateChanges(rt, study([klausur("2027-02-08")]));
    expect(notifications.presented).toEqual([{ title: "Prüfung verschoben", body: "Klausur B110 BWL: jetzt am Mo 08.02., 10:00" }]);
  });

  it("takes another central reader's first read as a baseline", async () => {
    const { rt, notifications } = runtime();
    await tellDateChanges(rt, study([klausur("2027-02-06")]));
    rt.device = { ...rt.device, remindedDates: { reader: CENTRAL_READER_VERSION - 1, marks: rt.device.remindedDates?.marks ?? [] } };
    await tellDateChanges(rt, study([klausur("2027-02-08")]));
    expect(notifications.presented).toEqual([]);
  });

  // Review 23.11.: before a fetch under a new reader the stored dates are the old reader's; the demo's move with the day.
  it("compares nothing before a fetch under this reader applied the dates, nor in the demo", async () => {
    const { rt, notifications } = runtime();
    await tellDateChanges(rt, study([klausur("2027-02-06")]));
    rt.reference = { ...rt.reference, checksums: {} };
    await tellDateChanges(rt, study([klausur("2027-02-08")]));
    // An empty checksum (a reader's reset) is no fetch either.
    rt.reference = { ...rt.reference, checksums: { "termine.json": "" } };
    await tellDateChanges(rt, study([klausur("2027-02-08")]));
    rt.device = { ...rt.device, demo: true };
    rt.reference = { ...rt.reference, checksums: { "termine.json": "def" } };
    await tellDateChanges(rt, study([klausur("2027-02-08")]));
    expect(notifications.presented).toEqual([]);
    rt.device = { ...rt.device, demo: false };
    await tellDateChanges(rt, study([klausur("2027-02-08")]));
    expect(notifications.presented.map((n) => n.title)).toEqual(["Prüfung verschoben"]);
  });

  it("keeps a change found while notifications can't ring for the first refresh after they can", async () => {
    const { rt, notifications } = runtime();
    await tellDateChanges(rt, study([klausur("2027-02-06")]));
    rt.device = { ...rt.device, notificationsOn: false };
    await tellDateChanges(rt, study([klausur("2027-02-08")]));
    expect(notifications.presented).toEqual([]);
    rt.device = { ...rt.device, notificationsOn: true };
    await tellDateChanges(rt, study([klausur("2027-02-08")]));
    expect(notifications.presented.map((n) => n.title)).toEqual(["Prüfung verschoben"]);
  });
});
