import { describe, expect, it } from "vitest";
import { berlinToUtc, mergeChanges, timetableChanges, type Session, type Timetable } from "@studium-autopilot/core";
import { DEVICE_DEFAULTS } from "../data/deviceRepo";
import { recordingNotifier } from "../native/testing/recordingNotifier";
import { EMPTY_DOCUMENTS } from "./documents";
import type { ChangeEntry, FolderRow } from "../state/documents";
import { ringsInIlias, tellChanges } from "./changes";
import type { Runtime } from "./runtime";

const DATES = ["2026-11-10", "2026-11-17", "2026-11-24", "2026-12-01", "2026-12-08", "2026-12-15"];
const series = [{ id: "alma:b180", source: "alma" as const, moduleCode: "B180", kind: "lecture" as const, title: "B180 Beispielkurs", semester: "WS 2026/27" }];
const session = (date: string, room: string): Session => ({ seriesId: "alma:b180", date, startMinute: 600, endMinute: 720, room, online: false, status: "normal" });
const before: Timetable = { series, sessions: DATES.map((date) => session(date, "Hörsaal 9")) };
/** The course moves to another room for the rest of the term. */
const after: Timetable = { series, sessions: DATES.map((date) => session(date, date < "2026-11-16" ? "Hörsaal 9" : "Hörsaal 21")) };

/** Just what `tellChanges` reads; device values are written to a database that keeps nothing. */
function runtime(now: { value: number }) {
  const notifications = recordingNotifier("granted");
  const diff = timetableChanges(before, after, { today: "2026-11-16", now: now.value });
  const rt = {
    deps: { clock: { now: () => now.value }, notifier: notifications.notifier },
    db: { run: async () => undefined },
    device: { ...DEVICE_DEFAULTS, deviceId: "d", sessionChanges: diff.kind === "compared" ? mergeChanges([], diff.changes, "2026-11-16") : [] },
    user: { onboarded: true },
    documents: EMPTY_DOCUMENTS,
  } as unknown as Runtime;
  return { rt, notifications };
}

describe("tellChanges", () => {
  it("rings a change for the rest of the term once, not again when a further day comes within two weeks", async () => {
    const now = { value: berlinToUtc("2026-11-16", 600) };
    const { rt, notifications } = runtime(now);
    await tellChanges(rt, after, now.value);
    expect(notifications.presented).toEqual([{ title: "Raum geändert", body: "B180 Vorlesung ab morgen: Raum geändert" }]);
    expect(rt.device.sessionChanges.map((c) => c.told)).toEqual([true, true, true, true, true]);
    now.value = berlinToUtc("2026-11-23", 600);
    await tellChanges(rt, after, now.value);
    expect(notifications.presented).toHaveLength(1);
  });

  it("leaves changes the student saw while it rang seen", async () => {
    const now = { value: berlinToUtc("2026-11-16", 600) };
    const { rt, notifications } = runtime(now);
    notifications.notifier.present = async () => {
      rt.device = { ...rt.device, sessionChanges: [] };
    };
    await tellChanges(rt, after, now.value);
    expect(rt.device.sessionChanges).toEqual([]);
  });
});

describe("what rings of ILIAS", () => {
  const AT = berlinToUtc("2026-11-16", 600);
  const change = (moduleId: string, kind: ChangeEntry["kind"], entry: "folder" | "file" | "item" | null): ChangeEntry =>
    ({ id: `${kind}:${moduleId}:${entry}`, kind, at: AT, units: [], moduleId, folderId: moduleId, entry: entry ? { kind: entry, row: {} } : null }) as ChangeEntry;
  const modules = ["S100", "B180", "E210"].map((code) => ({ id: `module:${code}`, moduleCode: code }) as FolderRow);

  it("rings edited texts and new items, never a new folder or session, whose files ring as Neue Unterlagen", async () => {
    const changes = [
      change("module:S100", "page", null),
      change("module:S100", "description", "file"),
      change("module:S100", "new", "item"),
      change("module:S100", "new", "folder"),
      change("module:B180", "new", "folder"),
      change("module:E210", "new", "item"),
    ];
    expect(changes.map(ringsInIlias)).toEqual([true, true, true, false, false, true]);
    const now = { value: AT };
    const { rt, notifications } = runtime(now);
    rt.device = { ...rt.device, sessionChanges: [] };
    rt.documents = { ...EMPTY_DOCUMENTS, modules, changes };
    await tellChanges(rt, after, AT);
    expect(notifications.presented).toEqual([{ title: "Änderungen in ILIAS", body: "S100: Kursseite und 2 weitere Änderungen\nE210: neuer Eintrag" }]);
  });

  it("stays quiet when a refresh found only new folders", async () => {
    const now = { value: AT };
    const { rt, notifications } = runtime(now);
    rt.device = { ...rt.device, sessionChanges: [] };
    rt.documents = { ...EMPTY_DOCUMENTS, modules, changes: [change("module:B180", "new", "folder")] };
    await tellChanges(rt, after, AT);
    expect(notifications.presented).toEqual([]);
  });
});
