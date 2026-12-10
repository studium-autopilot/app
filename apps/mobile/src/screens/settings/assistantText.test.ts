import { describe, expect, it } from "vitest";
import type { Connection } from "@studium-autopilot/connector/client";
import { berlinToUtc } from "@studium-autopilot/core";
import type { ConnectorSnapshot } from "../../state/connector";
import {
  assistantState,
  codeValidity,
  connectionAlert,
  connectionDetail,
  connectionName,
  deletionDay,
  documentTextLine,
  failureText,
  pairingLine,
  placesFull,
  placesFullLine,
  transferLine,
} from "./assistantText";

const TODAY = "2026-11-23";
const at = (date: string, minute: number) => berlinToUtc(date, minute);
const NOW = at(TODAY, 14 * 60 + 5);
const DAY = 86_400_000;

const connection = (patch: Partial<Connection> = {}): Connection => ({
  id: "g1",
  client: "claude.ai",
  kind: "web",
  since: at("2026-11-21", 9 * 60),
  refreshed: at(TODAY, 14 * 60 + 2),
  new: false,
  ended: null,
  ...patch,
});

const linked = (patch: Partial<ConnectorSnapshot> = {}): ConnectorSnapshot => ({
  available: true,
  linked: true,
  url: "https://mcp.studium-autopilot.de/mcp",
  connections: [connection()],
  maxConnections: 3,
  contactAt: NOW,
  uploadAt: NOW,
  deletedAfter: NOW + 30 * DAY,
  problem: null,
  deleting: false,
  decks: [],
  consentNotice: null,
  text: null,
  reminder: null,
  ...patch,
});

describe("the link's places", () => {
  it("are full at the server's number, ended connections counted, and say that number", () => {
    const three = [connection({ id: "a" }), connection({ id: "b" }), connection({ id: "c", ended: NOW - DAY })];
    expect([placesFull(three, 3), placesFull(three, 5), placesFull([...three, connection({ id: "d" }), connection({ id: "e" })], 5)]).toEqual([true, false, true]);
    expect(placesFullLine(3)).toBe("Alle 3 Plätze sind belegt");
    expect(placesFullLine(5)).toBe("Alle 5 Plätze sind belegt");
  });
});

describe("a connection's words", () => {
  it("names a web client by its host and a program by what the consent page said, with its host under it", () => {
    expect(connectionName(connection())).toBe("claude.ai");
    expect(connectionName(connection({ kind: "local" }))).toBe("Programm auf deinem Rechner");
    expect(connectionDetail(connection({ kind: "local" }), TODAY)).toBe("Herausgeber: claude.ai · seit Sa 21.11. · zuletzt aktiv 14:02");
    expect(connectionName(connection({ kind: "registered", client: "localhost" }))).toBe("Unbekanntes Programm");
    expect(connectionDetail(connection({ kind: "registered", client: "evil.example", refreshed: null }), TODAY)).toBe("Zugang an evil.example · seit Sa 21.11.");
  });

  it("marks a new one and one that ended before the student saw it", () => {
    expect(connectionDetail(connection({ new: true, since: at(TODAY, 13 * 60 + 58), refreshed: null }), TODAY)).toBe("Neu · seit heute 13:58");
    expect(connectionDetail(connection({ new: true, since: at(TODAY, 14 * 60 + 2), ended: at(TODAY, 14 * 60 + 5) }), TODAY)).toBe(
      "Beendet, bevor du es gesehen hast · 14:02 bis 14:05",
    );
  });

  it("asks whether it was the student, or says what an ended one means", () => {
    expect(connectionAlert(connection({ new: true, since: at(TODAY, 14 * 60) }), TODAY)).toEqual({
      title: "Neue Verbindung: claude.ai",
      message: "Seit heute 14:00 kann claude.ai dein Studium lesen. Warst du das?",
      ended: false,
    });
    const ended = connectionAlert(connection({ new: true, since: at(TODAY, 14 * 60), ended: at(TODAY, 14 * 60 + 3) }), TODAY);
    expect(ended).toMatchObject({ title: "Eine Verbindung hat dein Studium gelesen", ended: true });
    expect(ended.message).toBe(
      "Von 14:00 bis 14:03 war claude.ai verbunden, jetzt nicht mehr. Wenn du das nicht warst, hat jemand deinen Code benutzt. Gib Codes nie weiter.",
    );
    const program = connectionAlert(connection({ kind: "local", new: true, since: at(TODAY, 14 * 60), ended: at(TODAY, 14 * 60 + 3) }), TODAY);
    expect(program.message).toMatch(/^Von 14:00 bis 14:03 war ein Programm auf deinem Rechner von claude\.ai verbunden/);
    expect(connectionAlert(connection({ kind: "registered", client: "evil.example", new: true, since: at(TODAY, 14 * 60) }), TODAY)).toMatchObject({
      title: "Neue Verbindung: Unbekanntes Programm",
      message: "Seit heute 14:00 kann ein unbekanntes Programm mit Zugang an evil.example dein Studium lesen. Warst du das?",
    });
  });
});

describe("the code sheet", () => {
  it("says until when the code works, then that it ran out", () => {
    expect(codeValidity(NOW + 10 * 60_000, NOW, TODAY)).toEqual({ text: "Gültig bis 14:15", expired: false });
    expect(codeValidity(NOW, NOW, TODAY)).toEqual({ text: "Abgelaufen", expired: true });
  });

  it("waits until a connection that wasn't there before comes", () => {
    const before = new Set(["g1"]);
    expect(pairingLine([connection()], before)).toEqual({ text: "Wartet auf deinen Assistenten", connected: false, names: "" });
    expect(pairingLine([connection(), connection({ id: "g2", client: "chatgpt.com", new: true })], before)).toEqual({ text: "Verbunden: chatgpt.com", connected: true, names: "chatgpt.com" });
    expect(pairingLine([connection({ id: "g3", ended: NOW })], before).connected).toBe(false);
  });

  it("words every failure with what to do", () => {
    expect(failureText("limited", 30)).toBe("Bitte warte noch 30 Sekunden.");
    expect(failureText("limited", 1)).toBe("Bitte warte noch 1 Sekunde.");
    expect(failureText("limited", 90)).toBe("Bitte warte noch 2 Minuten.");
    expect(failureText("limited", 20_000)).toBe("Für heute gibt es keine neuen Codes mehr. Versuch es morgen wieder.");
    for (const reason of ["unsupported", "offline", "apple", "gate-off", "not-verified", "expired", "used", "refused", "full", "today", "open-today", "gone"] as const) expect(failureText(reason, null)).toMatch(/\.$/);
  });
});

describe("the topic's state and its Daten group", () => {
  it("is off, a new connection to confirm, a failing transfer, or the count", () => {
    expect(assistantState(linked({ linked: false, connections: [] }), NOW)).toEqual({ text: "Aus", tone: "muted" });
    expect(assistantState(linked({ linked: false, deleting: true }), NOW)).toEqual({ text: "Wird gelöscht", tone: "muted" });
    expect(assistantState(linked({ connections: [connection({ new: true })] }), NOW)).toEqual({ text: "Neu", tone: "warn" });
    expect(assistantState(linked(), NOW)).toEqual({ text: "1 Verbindung", tone: "muted" });
    expect(assistantState(linked({ connections: [] }), NOW)).toEqual({ text: "0 Verbindungen", tone: "muted" });
  });

  it("calls a transfer failed only after a day, except one too large for the server", () => {
    expect(transferLine(linked(), NOW, TODAY)).toEqual({ text: "Zuletzt gesendet heute 14:05", warn: false });
    expect(transferLine(linked({ problem: "offline", uploadAt: NOW - DAY + 1 }), NOW, TODAY).warn).toBe(false);
    expect(transferLine(linked({ problem: "server", uploadAt: NOW - DAY - 1 }), NOW, TODAY)).toEqual({ text: "Letzte Übertragung fehlgeschlagen", warn: true });
    expect(assistantState(linked({ problem: "server", uploadAt: NOW - DAY - 1 }), NOW)).toEqual({ text: "Fehler", tone: "warn" });
    expect(transferLine(linked({ problem: "too-large" }), NOW, TODAY)).toEqual({ text: "Deine Daten sind zu groß für den Server", warn: true });
    expect(transferLine(linked({ uploadAt: null }), NOW, TODAY).text).toBe("Noch nichts gesendet");
  });

  it("names the day the server deletes everything", () => {
    expect(deletionDay(NOW + 30 * DAY, TODAY)).toBe("Mi 23.12.");
  });
});

describe("the documents' text line", () => {
  const text = { at: at(TODAY, 14 * 60 + 2), documents: 46, left: 0, problem: null };
  it("says how many went and when, and how many older ones didn't fit", () => {
    expect(documentTextLine(text, TODAY)).toEqual({ title: "Text deiner Unterlagen", detail: "46 Unterlagen · gesendet heute 14:02", warn: false });
    expect(documentTextLine({ ...text, documents: 1, left: 1 }, TODAY).detail).toBe("1 Unterlage · gesendet heute 14:02 · 1 ältere passt nicht mehr");
    expect(documentTextLine({ ...text, left: 12 }, TODAY).detail).toBe("46 Unterlagen · gesendet heute 14:02 · 12 ältere passen nicht mehr");
  });

  it("names what keeps them from going, a warning only where the student or the app must act", () => {
    expect(documentTextLine({ ...text, at: null }, TODAY)).toMatchObject({ detail: "Noch nichts gesendet", warn: false });
    expect(documentTextLine({ ...text, documents: 0 }, TODAY)).toMatchObject({ detail: "Noch keine Unterlagen mit Text", warn: false });
    expect(documentTextLine({ ...text, at: null, problem: "offline" }, TODAY)).toMatchObject({ detail: "Server nicht erreichbar", warn: false });
    expect(documentTextLine({ ...text, problem: "offline" }, TODAY)).toMatchObject({ detail: "46 Unterlagen · gesendet heute 14:02", warn: false });
    expect(documentTextLine({ ...text, problem: "off" }, TODAY)).toMatchObject({ detail: "Auf dem Server noch nicht verfügbar", warn: false });
    expect(documentTextLine({ ...text, problem: "too-large" }, TODAY)).toMatchObject({ detail: "Zu groß für den Server", warn: true });
    expect(documentTextLine({ ...text, problem: "app" }, TODAY)).toMatchObject({ detail: "Letzte Übertragung fehlgeschlagen", warn: true });
  });
});
