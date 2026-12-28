/**
 * The words of Einstellungen › KI-Assistenten, its sheet and the "Neue Verbindung" alert (`AssistantSettings.tsx`,
 * `AssistantSheet.tsx`, `useConnectionAlerts.ts`): a connection's name and line, what went wrong, the transfers and the deletion
 * date. The connector's services return data (`services/connector/`); the sentences are here.
 */
import type { Connection } from "@studium-autopilot/connector/client";
import { toBerlin, type IsoDate } from "@studium-autopilot/core";
import type { LinkFailure } from "../../services/connector/link";
import type { PackProblem } from "../../data/deviceRepo";
import type { CardPackView, ConnectorSnapshot, DocumentTextView } from "../../state/connector";
import type { SettingTone } from "../../ui";
import { count, instant, joinParts, shortDate } from "../../ui/text";

const HOUR_S = 3_600;
const DAY_MS = 86_400_000;

/**
 * Every place of the link is taken: its places are the server's (`maxConnections`, 3 for every student, more on a link with its
 * own cap: docs/connector.md), and ended connections the app hasn't seen hold one too.
 */
export const placesFull = (connections: readonly Connection[], maxConnections: number): boolean =>
  connections.length >= maxConnections;

/** "Alle 3 Plätze sind belegt", with the link's own number. */
export const placesFullLine = (maxConnections: number): string =>
  `Alle ${count(maxConnections, "Platz", "Plätze")} sind belegt`;

/** What the consent page named, as the student saw it there: a host, a program on the computer, or a program nobody vouches for. */
export function connectionName(connection: Pick<Connection, "kind" | "client">): string {
  switch (connection.kind) {
    case "web":
      return connection.client;
    case "local":
      return "Programm auf deinem Rechner";
    case "registered":
      return "Unbekanntes Programm";
  }
}

/** The host behind a program's name, which the consent page showed under it; none for a web client, whose name is its host. */
function publisher(connection: Connection): string | null {
  switch (connection.kind) {
    case "web":
      return null;
    case "local":
      return `Herausgeber: ${connection.client}`;
    case "registered":
      return `Zugang an ${connection.client}`;
  }
}

/** "heute 14:02", or the day alone ("Mo 21.11.") for an earlier one. */
function since(ms: number, today: IsoDate): string {
  const { date } = toBerlin(ms);
  return date === today ? `heute ${instant(ms, today)}` : shortDate(date, today);
}

/** A connection's line under its name: new, ended before the student saw it, or since when and when last active. */
export function connectionDetail(connection: Connection, today: IsoDate): string {
  if (connection.ended !== null) {
    return joinParts(
      "Beendet, bevor du es gesehen hast",
      `${instant(connection.since, today)} bis ${instant(connection.ended, today)}`,
      publisher(connection),
    );
  }
  if (connection.new) return joinParts("Neu", `seit ${since(connection.since, today)}`, publisher(connection));
  return joinParts(
    publisher(connection),
    `seit ${since(connection.since, today)}`,
    connection.refreshed !== null ? `zuletzt aktiv ${instant(connection.refreshed, today)}` : null,
  );
}

/** Who the connection is, inside a sentence: the host, or the program with the host the consent page named. */
function subject(connection: Connection): string {
  switch (connection.kind) {
    case "web":
      return connection.client;
    case "local":
      return `ein Programm auf deinem Rechner von ${connection.client}`;
    case "registered":
      return `ein unbekanntes Programm mit Zugang an ${connection.client}`;
  }
}

/** The alert a connection the student hasn't seen yet raises, wherever the app is. */
export function connectionAlert(
  connection: Connection,
  today: IsoDate,
): { title: string; message: string; ended: boolean } {
  if (connection.ended !== null) {
    return {
      title: "Eine Verbindung hat dein Studium gelesen",
      message: `Von ${instant(connection.since, today)} bis ${instant(connection.ended, today)} war ${subject(connection)} verbunden, jetzt nicht mehr. Wenn du das nicht warst, hat jemand deinen Code benutzt. Gib Codes nie weiter.`,
      ended: true,
    };
  }
  return {
    title: `Neue Verbindung: ${connectionName(connection)}`,
    message: `Seit ${since(connection.since, today)} kann ${subject(connection)} dein Studium lesen. Warst du das?`,
    ended: false,
  };
}

/**
 * Why no code came, and what to do: each reason in its own words, so no two are the same (`assistantText.test.ts`). Only `apple`,
 * App Attest's, names Apple.
 */
export function failureText(reason: LinkFailure, retryAfter: number | null): string {
  switch (reason) {
    case "unsupported":
      return "Auf diesem Gerät nicht möglich.";
    case "offline":
      return "Keine Verbindung zum Server. Versuch es gleich noch einmal.";
    case "apple":
      return "Apple konnte die App gerade nicht bestätigen. Versuch es später noch einmal.";
    case "other-attest":
      return "Dieses Gerät konnte die App gerade nicht bestätigen. Versuch es später noch einmal.";
    case "work":
      return "Unser Server verlangt eine Bestätigung, die dieses Gerät nicht leisten kann. Versuch es später noch einmal.";
    case "gate-off":
      return "Verbinden ist auf unserem Server gerade ausgeschaltet. Versuch es später noch einmal.";
    case "not-verified":
      return "Unser Server hat die Bestätigung der App abgelehnt. Versuch es später noch einmal.";
    case "expired":
      return "Die Bestätigung der App hat zu lange gedauert. Versuch es noch einmal.";
    case "used":
      return "Diese Bestätigung wurde schon einmal verwendet. Versuch es noch einmal.";
    case "refused":
      return "Verbinden ist gerade nicht möglich.";
    case "full":
      return "Auf unserem Server ist gerade kein Platz für neue Verbindungen. Versuch es später noch einmal.";
    case "today":
      return "Der Server nimmt heute keine neuen Verbindungen mehr an. Versuch es morgen wieder.";
    case "open-today":
      return "Für heute sind alle Verbindungen von Geräten wie diesem vergeben. Versuch es morgen wieder.";
    case "limited":
      if (retryAfter === null || retryAfter > HOUR_S)
        return "Für heute gibt es keine neuen Codes mehr. Versuch es morgen wieder.";
      return retryAfter > 60
        ? `Bitte warte noch ${count(Math.ceil(retryAfter / 60), "Minute", "Minuten")}.`
        : `Bitte warte noch ${count(retryAfter, "Sekunde", "Sekunden")}.`;
    case "gone":
      return "Die Verbindung wurde auf dem Server gelöscht. Verbinde deinen Assistenten neu.";
    case "broken":
      return "Die App konnte die Verbindung auf diesem Gerät nicht vorbereiten. Es ist nichts Neues verbunden; versuch es noch einmal.";
  }
}

/**
 * A transfer that failed counts only after a day of them: one missed upload changes nothing the assistant reads. One the app
 * itself couldn't build or seal, or the server can't take, counts at once: the next try fails the same way.
 */
function failing(connector: ConnectorSnapshot, now: number): boolean {
  if (connector.problem === "too-large" || connector.problem === "app") return true;
  if (connector.problem === null) return false;
  const last = connector.uploadAt ?? connector.contactAt;
  return last === null || now - last > DAY_MS;
}

/** The Daten row: the last transfer, or what keeps them from going. */
export function transferLine(
  connector: ConnectorSnapshot,
  now: number,
  today: IsoDate,
): { text: string; warn: boolean } {
  if (connector.problem === "too-large") return { text: "Deine Daten sind zu groß für den Server", warn: true };
  if (failing(connector, now)) return { text: "Letzte Übertragung fehlgeschlagen", warn: true };
  return {
    text: connector.uploadAt !== null ? `Zuletzt gesendet ${since(connector.uploadAt, today)}` : "Noch nichts gesendet",
    warn: false,
  };
}

interface PackLine {
  title: string;
  detail: string;
  warn: boolean;
}
const NOTHING_SENT = { detail: "Noch nichts gesendet", warn: false };

/** What keeps a pack from going; null when nothing does. */
function keptBack({ at, problem }: { at: number | null; problem: PackProblem | null }): Omit<PackLine, "title"> | null {
  if (problem === "off") return { detail: "Auf dem Server noch nicht verfügbar", warn: false };
  if (problem === "too-large") return { detail: "Zu groß für den Server", warn: true };
  if (problem === "app" || problem === "server") return { detail: "Letzte Übertragung fehlgeschlagen", warn: true };
  return at === null && problem === "offline" ? { detail: "Server nicht erreichbar", warn: false } : null;
}

/** The Daten row of the flashcards, as the documents' text's: how many decks went and when, and how many didn't fit. */
export function cardPackLine(cards: CardPackView, today: IsoDate): PackLine {
  const title = "Deine Karteikarten";
  const kept = keptBack(cards);
  if (kept || cards.at === null) return { title, ...(kept ?? NOTHING_SENT) };
  if (cards.decks + cards.left === 0) return { title, detail: "Noch keine Kartenstapel", warn: false };
  const left = cards.left > 0 ? `${count(cards.left, "Stapel passt", "Stapel passen")} nicht mehr` : null;
  return {
    title,
    detail: joinParts(count(cards.decks, "Stapel", "Stapel"), `gesendet ${since(cards.at, today)}`, left),
    warn: false,
  };
}

/**
 * The Daten row of the documents' text: how many went and when, how many older ones didn't fit, or what keeps them from going.
 * Offline counts only when nothing ever went: the next contact tries again.
 */
export function documentTextLine(text: DocumentTextView, today: IsoDate): PackLine {
  const title = "Text deiner Unterlagen";
  const kept = keptBack(text);
  if (kept || text.at === null) return { title, ...(kept ?? NOTHING_SENT) };
  if (text.documents === 0) return { title, detail: "Noch keine Unterlagen mit Text", warn: false };
  const left = text.left > 0 ? `${count(text.left, "ältere passt", "ältere passen")} nicht mehr` : null;
  return {
    title,
    detail: joinParts(count(text.documents, "Unterlage", "Unterlagen"), `gesendet ${since(text.at, today)}`, left),
    warn: false,
  };
}

/** The day the server deletes everything unless the app sends something before. */
export function deletionDay(deletedAfter: number, today: IsoDate): string {
  return shortDate(toBerlin(deletedAfter).date, today);
}

/** The topic's state in Einstellungen' list: off, a connection to confirm, a transfer that keeps failing, or how many. */
export function assistantState(connector: ConnectorSnapshot, now: number): { text: string; tone: SettingTone } {
  if (!connector.linked) return { text: connector.deleting ? "Wird gelöscht" : "Aus", tone: "muted" };
  if (connector.connections.some((connection) => connection.new)) return { text: "Neu", tone: "warn" };
  if (failing(connector, now)) return { text: "Fehler", tone: "warn" };
  return { text: count(connector.connections.length, "Verbindung", "Verbindungen"), tone: "muted" };
}

/** Under the code: until when it works, or that it ran out (10 minutes, `POST /v1/link`). */
export function codeValidity(expiresAt: number, now: number, today: IsoDate): { text: string; expired: boolean } {
  return now >= expiresAt
    ? { text: "Abgelaufen", expired: true }
    : { text: `Gültig bis ${instant(expiresAt, today)}`, expired: false };
}

/** The code sheet's line about the assistant: waiting, or the connections that came while it was open. */
export function pairingLine(
  connections: readonly Connection[],
  before: ReadonlySet<string>,
): { text: string; connected: boolean; names: string } {
  const names = connections
    .filter((connection) => connection.ended === null && !before.has(connection.id))
    .map(connectionName);
  return names.length
    ? { text: `Verbunden: ${joinParts(...names)}`, connected: true, names: joinParts(...names) }
    : { text: "Wartet auf deinen Assistenten", connected: false, names: "" };
}
