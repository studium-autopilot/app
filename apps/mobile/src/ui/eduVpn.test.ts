import { describe, expect, it } from "vitest";
import { EDUVPN_APP_STORE_URL, eduVpnLink, VPN_DOWNLOAD_TEXT, VPN_SHORT_TEXT, VPN_TEXT, vpnLoginText } from "./eduVpn";

describe("eduVPN's App Store page", () => {
  it("is the client for iPhone and iPad, not the Mac app an iPhone can't install", () => {
    expect(EDUVPN_APP_STORE_URL).toBe("https://apps.apple.com/de/app/eduvpn-client/id1292557340");
    expect(EDUVPN_APP_STORE_URL).not.toContain("id1317704208");
  });

  it("is where iOS sends the student, as before", () => {
    expect(eduVpnLink(false)).toEqual({ label: "eduVPN im App Store", url: "https://apps.apple.com/de/app/eduvpn-client/id1292557340" });
  });
});

describe("eduVPN in the Windows app", () => {
  it("is eduVPN's own download of its Windows client, never the App Store", () => {
    expect(eduVpnLink(true)).toEqual({ label: "eduVPN für Windows", url: "https://app.eduvpn.org/#windows" });
  });
});

describe("the eduVPN hint", () => {
  it("names only the services that got no answer", () => {
    expect(VPN_TEXT.ilias).toMatch(/^ILIAS ist von außerhalb der Uni nur mit eduVPN erreichbar\./);
    expect(VPN_TEXT.alma).toMatch(/^Alma ist von außerhalb der Uni nur mit eduVPN erreichbar\./);
    expect(VPN_TEXT.both).toMatch(/^ILIAS und Alma sind von außerhalb der Uni nur mit eduVPN erreichbar\./);
    expect([VPN_TEXT.ilias, VPN_SHORT_TEXT.ilias, VPN_DOWNLOAD_TEXT, vpnLoginText(false), vpnLoginText(true)].some((text) => text.includes("Alma"))).toBe(false);
    expect([VPN_TEXT.alma, VPN_SHORT_TEXT.alma].some((text) => text.includes("ILIAS"))).toBe(false);
  });

  it("tells a student already on eduVPN that the server isn't answering", () => {
    expect(VPN_TEXT.ilias).toContain("Schon verbunden? Dann antwortet ILIAS gerade nicht, versuch es später noch einmal.");
    expect(VPN_TEXT.alma).toContain("Schon verbunden? Dann antwortet Alma gerade nicht, versuch es später noch einmal.");
    expect(VPN_TEXT.both).toContain("Schon verbunden? Dann antworten ILIAS und Alma gerade nicht, versuch es später noch einmal.");
    for (const desktop of [false, true]) expect(vpnLoginText(desktop)).toContain("Schon verbunden? Dann antwortet ILIAS gerade nicht");
    expect(VPN_DOWNLOAD_TEXT).toMatch(/^ILIAS antwortet nicht\b.*eduVPN/);
  });

  // Review 21.11. (E2-2): the download toast carried three sentences, 17 words, for its 4 s.
  it("keeps the download toast to one short sentence, as a toast is (docs/design.md), read within its 4 s", () => {
    expect(VPN_DOWNLOAD_TEXT.match(/[.?!]/g)).toHaveLength(1);
    expect(VPN_DOWNLOAD_TEXT.split(/\s+/).length).toBeLessThanOrEqual(11);
  });

  // Review 21.11. (E2-3): the Uni-Login's text ended two sentences in a row with "noch einmal".
  it("says each step once: no text repeats \"noch einmal\"", () => {
    for (const text of [...Object.values(VPN_TEXT), VPN_DOWNLOAD_TEXT, vpnLoginText(false), vpnLoginText(true)]) expect(text.split("noch einmal").length).toBeLessThanOrEqual(2);
  });

  // Review 22.11. (N1-3): the Uni-Login's text asked for a tap on "Verbinden" while the button was grey: the form empties the
  // password after every attempt, and the button waits for one.
  it("asks for the password before \"Verbinden\" on the Uni-Login", () => {
    expect(vpnLoginText(false)).toContain("Melde dich in der eduVPN-App an, gib dein Passwort ein und tippe auf Verbinden.");
  });

  it("names no tap in the Windows app, where a mouse or the keyboard connects", () => {
    expect(vpnLoginText(true)).toContain("Melde dich in der eduVPN-App an, gib dein Passwort ein und verbinde dich.");
    expect(vpnLoginText(true)).not.toMatch(/tipp/i);
  });
});
