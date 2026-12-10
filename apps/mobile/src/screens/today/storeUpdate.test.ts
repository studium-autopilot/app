import { describe, expect, it } from "vitest";
import { APP_STORE_URL, shouldOfferStoreUpdate } from "./storeUpdate";

describe("the App Store card on Heute", () => {
  it("shows on the frozen iOS runtimes 4 and 5", () => {
    expect(shouldOfferStoreUpdate({ os: "ios", runtime: "4" })).toBe(true);
    expect(shouldOfferStoreUpdate({ os: "ios", runtime: "5" })).toBe(true);
  });

  it("never on the current runtime, later ones or the old ones oracle serves", () => {
    for (const runtime of ["6", "7", "3", "1", "40", "5.0", " 5", ""]) expect(shouldOfferStoreUpdate({ os: "ios", runtime })).toBe(false);
  });

  it("never without a runtime: the web export, the Windows app", () => {
    expect(shouldOfferStoreUpdate({ os: "ios", runtime: null })).toBe(false);
    expect(shouldOfferStoreUpdate({ os: "web", runtime: null })).toBe(false);
  });

  it("never on Android, whose runtimes are another line and have no App Store", () => {
    expect(shouldOfferStoreUpdate({ os: "android", runtime: "4" })).toBe(false);
    expect(shouldOfferStoreUpdate({ os: "android", runtime: "a1" })).toBe(false);
    expect(shouldOfferStoreUpdate({ os: "web", runtime: "5" })).toBe(false);
  });

  it("opens the app's own App Store page", () => {
    expect(APP_STORE_URL).toBe("https://apps.apple.com/de/app/id6833452900");
  });
});
