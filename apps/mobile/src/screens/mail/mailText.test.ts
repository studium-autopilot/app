import { berlinToUtc } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { parseAddressList } from "@studium-autopilot/uni";
import { addressField, attachmentGoneText, attachmentMeta, failureText, forwarded, listTime, quoted, replyIntro, rowPerson } from "./mailText";

const erika = { name: "Erika Musterfrau", address: "erika@example.org" };

describe("mail texts", () => {
  it("says list times as short as the day allows", () => {
    expect(listTime(berlinToUtc("2026-11-11", 14 * 60 + 5), "2026-11-11")).toBe("14:05");
    expect(listTime(berlinToUtc("2026-11-10", 9 * 60), "2026-11-11")).toBe("gestern");
    expect(listTime(berlinToUtc("2026-10-02", 9 * 60), "2026-11-11")).toBe("02.10.");
    expect(listTime(berlinToUtc("2025-12-30", 9 * 60), "2026-11-11")).toBe("30.12.2025");
  });

  it("names the sender in the inbox and the recipients elsewhere", () => {
    expect(rowPerson("inbox", erika, [])).toBe("Erika Musterfrau");
    expect(rowPerson("inbox", { name: null, address: "info@example.org" }, [])).toBe("info@example.org");
    expect(rowPerson("sent", null, [erika])).toBe("An Erika Musterfrau");
    expect(rowPerson("sent", null, [erika, erika, erika])).toBe("An Erika Musterfrau und 2 weitere");
  });

  it("gives an attachment's type and its file size", () => {
    expect(attachmentMeta("Merkblatt.pdf", "application/pdf", 240_000)).toBe("PDF · 180 KB");
    expect(attachmentMeta("ohne", "image/png", 4_000)).toBe("PNG · 3 KB");
  });

  it("writes a reply's addresses so that the field reads back the same", () => {
    const fields = addressField([erika, { name: "Muster, Max", address: "max@example.org" }, { name: null, address: "info@example.org" }]);
    expect(fields).toBe('Erika Musterfrau <erika@example.org>, "Muster, Max" <max@example.org>, info@example.org');
    expect(parseAddressList(fields)).toEqual({
      addresses: [erika, { name: "Muster, Max", address: "max@example.org" }, { name: null, address: "info@example.org" }],
      invalid: [],
    });
  });

  it("quotes a reply under one intro line", () => {
    const intro = replyIntro(berlinToUtc("2026-11-11", 14 * 60 + 5), erika);
    expect(intro).toBe("Am Mittwoch, 11. November 2026, 14:05 schrieb Erika Musterfrau:");
    expect(quoted(intro, "Hallo\n\nGruß")).toBe(`${intro}\n> Hallo\n>\n> Gruß`);
  });

  it("puts the head of a forwarded mail above its text", () => {
    const text = forwarded({ from: erika, to: [], subject: "Folien", receivedAt: berlinToUtc("2026-11-11", 600) }, "Anbei.");
    expect(text.split("\n")).toEqual([
      "-------- Weitergeleitete Nachricht --------",
      "Betreff: Folien",
      "Datum: Mittwoch, 11. November 2026, 10:00",
      "Von: Erika Musterfrau <erika@example.org>",
      "An: ",
      "",
      "Anbei.",
    ]);
  });

  it("leaves a refused login to the lock card and says the rest in one sentence", () => {
    expect(failureText({ kind: "login-failed", attempt: { kind: "done", outcome: { kind: "rejected" } } })).toBeNull();
    expect(failureText({ kind: "login-failed", attempt: { kind: "refused", reason: "rejected" } })).toBeNull();
    expect(failureText({ kind: "unavailable", error: "timeout" })).toBe("Der Mailserver der Uni ist gerade nicht erreichbar.");
    expect(failureText({ kind: "recipients-refused", addresses: ["x@example.org"] })).toContain("x@example.org");
  });
});

describe("an attachment gone from the cache", () => {
  it("on iOS asks for another tap", () => {
    expect(attachmentGoneText(false)).toBe("Der Anhang ist nicht mehr auf diesem Gerät. Tippe ihn noch einmal an, um ihn neu zu laden.");
  });

  it("in the Windows app asks to open it again, by mouse or keyboard", () => {
    expect(attachmentGoneText(true)).toBe("Der Anhang ist nicht mehr auf diesem Gerät. Öffne ihn noch einmal, um ihn neu zu laden.");
  });
});
