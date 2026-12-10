import { describe, expect, it, vi } from "vitest";

// Android: no iPhone, iPad, iCloud, Files app or App Store in its words (A1-4, A3-3); iOS's and the Windows app's stay in their
// own tests (`storageText.test.ts`, `relayText.test.ts`, `eduVpn.test.ts`, `labels.desktop.test.ts`).
vi.mock("react-native", () => ({ Platform: { OS: "android", isPad: false } }));
vi.mock("../native/desktopPlatform", () => ({ desktopScreens: () => false, insideDesktopApp: () => false }));

const { deviceWord } = await import("../screens/settings/deviceWord");
const { documentsLanding, storageChoices, storageDetail, storageProblem } = await import("../screens/settings/storageText");
const { ADD_DEVICE_DETAIL, RELAY_CONFIRM, RELAY_CONSENT_PARTS, relayDetail, relayLabel } = await import("../screens/settings/relayText");
const { eduVpnLink } = await import("./eduVpn");

const APPLE = /iPhone|iPad|iCloud|Dateien-App|App Store/;
const device = deviceWord();

describe("words on Android", () => {
  it("name this device Android, never an iPhone", () => {
    expect(device).toBe("Android");
    expect(relayLabel(device)).toBe("Android");
  });

  it("put the documents in the student's folder on this device, never in iCloud Drive or the Files app", () => {
    expect(storageChoices(device)).toEqual([{ key: "device", label: "Auf diesem Gerät", meta: "In deinem Ordner, zu öffnen mit deinen anderen Apps" }]);
    expect(documentsLanding(device)).toBe("in deinem Ordner auf diesem Gerät");
    for (const problem of ["icloud-off", "icloud-full", null] as const) {
      const status = { chosen: "icloud", active: "device", moving: false, problem } as const;
      expect(storageProblem(status, device)).toBeNull();
      expect(storageDetail(status, device).text).not.toMatch(APPLE);
    }
  });

  it("let the relay's row, its consent and its dialogs say this device without naming an iPhone or iPad for it", () => {
    const today = "2026-12-06";
    const on = { supported: true, on: true, devices: 2, problem: "offline", lastSyncAt: null, running: false } as unknown as Parameters<typeof relayDetail>[0];
    expect(relayDetail(on, false, device, today).text).toBe("Offline, deine Änderungen warten auf diesem Gerät.");
    expect(ADD_DEVICE_DETAIL[device]).toBe("Für dein iPhone, dein iPad, deinen PC oder ein weiteres Android-Gerät");
    // An Android device sets the sync up itself, so its "Alle Geräte trennen" is its own, not the iPhone's.
    expect(RELAY_CONFIRM.remove("Windows-PC", device).text).not.toMatch(APPLE);
    expect(JSON.stringify(RELAY_CONSENT_PARTS)).not.toMatch(APPLE);
  });

  it("send the student to eduVPN on Google Play, not the App Store", () => {
    expect(eduVpnLink(false, "android")).toEqual({ label: "eduVPN bei Google Play", url: "https://play.google.com/store/apps/details?id=nl.eduvpn.app" });
    expect(eduVpnLink(false, "ios")).toEqual({ label: "eduVPN im App Store", url: "https://apps.apple.com/de/app/eduvpn-client/id1292557340" });
    expect(eduVpnLink(false)).toEqual(eduVpnLink(false, "ios"));
    expect(eduVpnLink(true, "android").label).toBe("eduVPN für Windows");
  });
});
