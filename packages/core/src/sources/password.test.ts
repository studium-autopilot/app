import { describe, expect, it } from "vitest";
import { isOnlineRoom } from "./online";
import { mayContainPassword, withoutPassword } from "./password";

// Invented course passwords; never real ones (AGENTS.md).
describe("withoutPassword", () => {
  it.each([
    ["S110 Übung (Passwort: Kunstwort-7Q)", "S110 Übung"],
    ["S110 Übung - PASSWORT Kunstwort-7Q", "S110 Übung"],
    ["S110 Übung (Kurspasswort: Kunstwort-7Q)", "S110 Übung"],
    ["Kurs Y (PW: Kunstwort-7Q)", "Kurs Y"],
    ["Kurs Z | Einschreibeschlüssel: Kunstwort-7Q", "Kurs Z"],
    ["Kurs Z ＰＡＳＳＷＯＲＴ：Kunstwort-7Q", "Kurs Z"],
    ["Kurs (PW1234)", "Kurs"],
    ["Kurs - pwd: x1", "Kurs"],
    ["Kurs (KW: X9)", "Kurs"],
    ["Kurs (P/W: x)", "Kurs"],
    ["Kurs, Key: x7Q", "Kurs"],
    ["Hausaufgabe 2 – Passwort: Fuchs77", "Hausaufgabe 2"],
    ["B110 Statistik (Pass\u202Ewort: x7)", "B110 Statistik"],
    ["Statistik (enrolment key: abc)", "Statistik"],
  ])("cuts %s", (title, safe) => {
    expect(withoutPassword(title)).toBe(safe);
  });

  it.each(["Kurs Z Pass-wort Kunstwort-7Q", "Kurs PW1234", "Kunstwort-7Q ist das Passwort für S110", "Passwort: Kunstwort-7Q"])(
    "keeps nothing when no clean part remains: %s",
    (title) => {
      expect(withoutPassword(title)).toBe("");
    },
  );

  it.each([
    "S110 PW-Statistik",
    "B200 Finanzierung - Key: Takeaways",
    "B200 Finanzierung - Key: Takeaways.",
    "E130 Makroökonomik I: Schlüssel zum Verständnis",
    "Passwortsicherheit (IT-Sicherheit)",
    "Key Concepts in Economics",
    "Passau-Exkursion",
    "KW 42 Vorlesung",
    "Kompass: 3 Wege",
    "Laptop-Workshop",
    "Regression mit R² und x₁ – ½ Blatt",
  ])("leaves ordinary titles alone: %s", (title) => {
    expect(withoutPassword(title)).toBe(title);
    expect(mayContainPassword(title)).toBe(false);
  });
});

describe("isOnlineRoom", () => {
  it.each(["online per Zoom", "Zoom", "Online-Sitzung", "per Webex", "MS Teams", "BigBlueButton", "BBB", "https://zoom.us/j/1", "HS 1 und online"])(
    "%s is online",
    (room) => expect(isOnlineRoom(room)).toBe(true),
  );
  it.each(["Kupferbau HS 25", "Onlinekurs-Raum 3", "Projektteams-Raum", "", "Hörsaal 1 (Keplerstraße 2)", undefined])("%s is a room", (room) =>
    expect(isOnlineRoom(room)).toBe(false),
  );
});
