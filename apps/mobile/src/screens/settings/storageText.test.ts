import { describe, expect, it } from "vitest";
import type { DocumentStorageStatus } from "../../state/store";
import { documentsLanding, preparedText, storageChoices, storageDetail, storageProblem } from "./storageText";

const status = (patch: Partial<DocumentStorageStatus>): DocumentStorageStatus => ({ chosen: "icloud", active: "icloud", moving: false, problem: null, ...patch });

describe("document storage texts", () => {
  it("names the device's own place as the Files app does", () => {
    expect(storageChoices("iPhone").map((choice) => choice.label)).toEqual(["iCloud Drive", "Auf meinem iPhone"]);
    expect(storageChoices("iPad")).toEqual([
      { key: "icloud", label: "iCloud Drive", meta: "Auf iPhone, iPad und Mac · belegt iCloud-Speicher" },
      { key: "device", label: "Auf meinem iPad", meta: "Nur auf diesem Gerät" },
    ]);
    expect(documentsLanding("iPhone")).toBe("in der Dateien-App");
    expect(documentsLanding("iPad")).toBe("in der Dateien-App");
  });

  it("says what the current place means, or that files are moving", () => {
    expect(storageDetail(status({}), "iPad")).toEqual({ text: "Auf iPhone, iPad und Mac · belegt iCloud-Speicher", warn: false });
    expect(storageDetail(status({ active: "device", chosen: "device" }), "iPad")).toEqual({ text: "Nur auf diesem Gerät", warn: false });
    expect(storageDetail(status({ moving: true, problem: "icloud-off" }), "iPad")).toEqual({ text: "Verschiebe Unterlagen …", warn: false });
  });

  it("warns when iCloud can't take the files", () => {
    expect(storageDetail(status({ active: "device", problem: "icloud-off" }), "iPad")).toEqual({ text: "iCloud Drive ist aus, die Unterlagen liegen vorerst auf diesem iPad.", warn: true });
    expect(storageProblem(status({ problem: "icloud-full" }), "iPhone")).toBe("iCloud-Speicher voll, neue Unterlagen liegen vorerst nur auf diesem iPhone.");
    expect(storageProblem(status({}), "iPad")).toBeNull();
  });

  it("explains a file that isn't ready to open", () => {
    expect(preparedText("ready")).toBeNull();
    expect(preparedText("pending")).toBe("Die Datei ist noch nicht bereit. Versuch es gleich noch einmal.");
  });

  describe("on Android", () => {
    it("has one place, the device, and never speaks of iCloud or the Files app", () => {
      expect(storageChoices("Android")).toEqual([{ key: "device", label: "Auf diesem Gerät", meta: "In deinem Ordner, zu öffnen mit deinen anderen Apps" }]);
      expect(documentsLanding("Android")).toBe("in deinem Ordner auf diesem Gerät");
      for (const problem of ["icloud-off", "icloud-full"] as const) {
        expect(storageProblem(status({ active: "device", problem }), "Android")).toBeNull();
        expect(storageDetail(status({ active: "device", problem }), "Android").text).not.toMatch(/iCloud|iPhone|iPad/);
      }
    });
  });

  // docs/desktop.md › Files: the Windows app keeps the documents in Documents\Studium Autopilot and has no iCloud Drive.
  describe("in the Windows app", () => {
    it("has one place, the folder as Explorer names it, and says how the files open", () => {
      expect(storageChoices("PC")).toEqual([{ key: "device", label: "Auf diesem PC", meta: "In Dokumente › Studium Autopilot, zu öffnen im Explorer und mit deinen Standard-Apps" }]);
      expect(storageDetail(status({ active: "device", chosen: "device" }), "PC")).toEqual({
        text: "In Dokumente › Studium Autopilot, zu öffnen im Explorer und mit deinen Standard-Apps",
        warn: false,
      });
      expect(documentsLanding("PC")).toBe("in deinem Ordner Dokumente › Studium Autopilot");
    });

    it("never speaks of iCloud, also where a profile once chose it", () => {
      for (const problem of ["icloud-off", "icloud-full"] as const) {
        expect(storageProblem(status({ active: "device", problem }), "PC")).toBeNull();
        expect(storageDetail(status({ active: "device", problem }), "PC").text).not.toMatch(/iCloud|iPhone|iPad/);
      }
      expect(JSON.stringify(storageChoices("PC"))).not.toMatch(/iCloud|iPhone|iPad|Dateien-App/);
    });
  });
});
