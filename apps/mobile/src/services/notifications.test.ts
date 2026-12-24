import { describe, expect, it } from "vitest";
import type { FolderReport, SyncReport } from "@studium-autopilot/uni";
import { DEVICE_DEFAULTS } from "../data/deviceRepo";
import type { NotificationPermission } from "../native/notifier";
import { recordingNotifier } from "../native/testing/recordingNotifier";
import { openAnswers } from "./notificationAnswer";
import { newDocumentsText } from "./notificationText";
import { notifyNewDocuments } from "./notifications";
import type { Runtime } from "./runtime";

const one = (moduleCode: string | null, newDocuments: number, newVersions: number) =>
  newDocumentsText([{ moduleCode, newDocuments, newVersions }]);

describe("newDocumentsText", () => {
  it("counts new documents in the module, singular and plural", () => {
    expect(one("B110", 3, 0)).toEqual({ title: "Neue Unterlagen", body: "3 neue Unterlagen in B110" });
    expect(one("B110", 1, 0)).toEqual({ title: "Neue Unterlagen", body: "1 neue Unterlage in B110" });
  });

  it("names new versions only when no new document came", () => {
    expect(one("B110", 0, 2)).toEqual({ title: "Neue Fassung", body: "2 neue Fassungen in B110" });
    expect(one("B110", 0, 1)).toEqual({ title: "Neue Fassung", body: "1 neue Fassung in B110" });
    expect(one("B110", 2, 5)).toEqual({ title: "Neue Unterlagen", body: "2 neue Unterlagen in B110" });
  });

  it("leaves out the place for a folder without a module code", () => {
    expect(one(null, 2, 0)).toEqual({ title: "Neue Unterlagen", body: "2 neue Unterlagen" });
    expect(one(null, 0, 1)).toEqual({ title: "Neue Fassung", body: "1 neue Fassung" });
  });

  it("says several modules in one notification, a line each, and counts what doesn't fit", () => {
    const folders = ["B110", "B180", "S100", "S110", "E101"].map((moduleCode, i) => ({
      moduleCode,
      newDocuments: i === 1 ? 0 : 2,
      newVersions: 1,
    }));
    expect(newDocumentsText(folders.slice(0, 2))).toEqual({
      title: "Neue Unterlagen",
      body: "B110: 2 neue Unterlagen\nB180: 1 neue Fassung",
    });
    expect(newDocumentsText(folders).body).toBe(
      "B110: 2 neue Unterlagen\nB180: 1 neue Fassung\nS100: 2 neue Unterlagen\nund 2 weitere",
    );
    expect(
      newDocumentsText([
        { moduleCode: "B110", newDocuments: 0, newVersions: 1 },
        { moduleCode: null, newDocuments: 0, newVersions: 2 },
      ]),
    ).toEqual({
      title: "Neue Fassungen",
      body: "B110: 1 neue Fassung\n2 neue Fassungen",
    });
  });
});

describe("notifyNewDocuments", () => {
  const folder = (moduleCode: string | null, news: Partial<FolderReport>): FolderReport => ({
    key: `folder:${moduleCode ?? "none"}`,
    moduleCode,
    newDocuments: 0,
    firstSyncDocuments: 0,
    newVersions: 0,
    removed: 0,
    ...news,
  });
  const report = (folders: FolderReport[]) => ({ folders }) as SyncReport;
  /** Just what `notifyNewDocuments` reads. */
  function runtime(permission: NotificationPermission, notificationsOn = true, documents = true) {
    const notifications = recordingNotifier(permission);
    const changeNotifications = { ...DEVICE_DEFAULTS.changeNotifications, documents };
    const rt = {
      deps: { notifier: notifications.notifier, clock: { now: () => 0 } },
      answers: openAnswers(),
      changed: () => undefined,
      device: { ...DEVICE_DEFAULTS, notificationsOn, changeNotifications },
    } as unknown as Runtime;
    return { rt, notifications };
  }

  // Deep dive 22.11.: one notification per folder came six or eight at once at the start of a semester.
  it("shows one notification for every module folder with news, never for a course's first sync or removed files", async () => {
    const { rt, notifications } = runtime("granted");
    await notifyNewDocuments(
      rt,
      report([
        folder("B110", { newDocuments: 2, newVersions: 1 }),
        folder("S100", { firstSyncDocuments: 14 }),
        folder("E210", { removed: 3 }),
        folder("B180", { newVersions: 1 }),
      ]),
    );
    expect(notifications.presented).toEqual([
      { title: "Neue Unterlagen", body: "B110: 2 neue Unterlagen\nB180: 1 neue Fassung" },
    ]);
  });

  it("stays quiet with either switch off, and while iOS hasn't allowed, without asking", async () => {
    const news = report([folder("B110", { newDocuments: 1 })]);
    for (const { rt, notifications } of [
      runtime("granted", false),
      runtime("granted", true, false),
      runtime("undetermined"),
      runtime("denied"),
    ]) {
      await notifyNewDocuments(rt, news);
      expect(notifications.presented).toEqual([]);
      expect(notifications.requests()).toBe(0);
    }
  });
});
