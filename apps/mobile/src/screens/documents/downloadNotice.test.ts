import { describe, expect, it } from "vitest";
import { downloadNotice } from "./downloadNotice";

describe("downloadNotice", () => {
  it("says why ILIAS kept the file and offers its page", () => {
    expect(downloadNotice("no-access")).toEqual({ text: "In ILIAS hast du keinen Zugriff auf diese Datei.", action: "ilias" });
    for (const outcome of ["gone", "too-large", "not-a-file"] as const) expect(downloadNotice(outcome)?.action).toBe("ilias");
  });

  it("asks to try again after a broken download, without the ILIAS page", () => {
    expect(downloadNotice("failed")).toEqual({ text: "Laden hat nicht geklappt. Versuch es noch einmal.", action: null });
  });

  it("leads to the Uni-Login when the device has none", () => {
    expect(downloadNotice("no-login")).toEqual({ text: "Melde dich mit deinem Uni-Login an, um die Datei zu laden.", action: "login" });
  });

  it("names eduVPN outside the university network and offers its App Store page", () => {
    expect(downloadNotice("vpn-required")).toEqual({ text: "ILIAS antwortet nicht: Außerhalb der Uni geht es nur mit eduVPN.", action: "eduvpn" });
  });

  it("stays quiet when the file came, is on its way, or the refresh line has the problem", () => {
    for (const outcome of ["done", "busy", "offline", "login-rejected", "storage-full"] as const) expect(downloadNotice(outcome)).toBeNull();
  });
});
