/**
 * The Postfach's words: list times, sender lines, sizes, the failures as one sentence each, the address fields of a new mail
 * and the lines of a reply or forward. The mail package returns data; these are the only German sentences about mail.
 */
import { addDays, formatClock, toBerlin, type IsoDate } from "@studium-autopilot/core";
import type { MailAddress, MailFailure, MailFolder } from "@studium-autopilot/uni";
import { dayMonth, fileSize, fullDate, joinParts, longDayWithYear } from "../../ui/text";

export const FOLDER_LABEL: Readonly<Record<MailFolder, string>> = {
  inbox: "Eingang",
  sent: "Gesendet",
  drafts: "Entwürfe",
};

/** List time: "14:05" today, "gestern", "09.11." within the year, "09.11.2025" before. */
export function listTime(ms: number, today: IsoDate): string {
  const { date, minute } = toBerlin(ms);
  if (date === today) return formatClock(minute);
  if (date === addDays(today, -1)) return "gestern";
  return date.slice(0, 4) === today.slice(0, 4) ? dayMonth(date) : fullDate(date);
}

/** A mail's own time on its page: "Mittwoch, 11. November 2026, 14:05". */
export function mailTime(ms: number): string {
  const { date, minute } = toBerlin(ms);
  return `${longDayWithYear(date)}, ${formatClock(minute)}`;
}

/** The name if there is one, else the address. */
export function personOf(address: MailAddress): string {
  return address.name?.trim() || address.address;
}

/** "Erika Musterfrau <erika@example.org>", or the address alone. */
export function fullAddress(address: MailAddress): string {
  const name = address.name?.trim();
  return name ? `${name} <${address.address}>` : address.address;
}

/** Who a list row names: the sender in the inbox, the recipients in Gesendet and Entwürfe. */
export function rowPerson(folder: MailFolder, from: MailAddress | null, to: readonly MailAddress[]): string {
  if (folder === "inbox") return from ? personOf(from) : "Unbekannter Absender";
  if (!to.length) return "Ohne Empfänger";
  const [first] = to;
  return to.length === 1 && first ? `An ${personOf(first)}` : `An ${personOf(first!)} und ${to.length - 1} weitere`;
}

export const NO_SUBJECT = "(Ohne Betreff)";

/** "PDF · 180 KB": the type from the extension or the MIME type, the size of the file (base64 is 4/3 of it). */
export function attachmentMeta(fileName: string, mimeType: string, encodedSize: number): string {
  const extension = /\.([A-Za-z0-9]{1,8})$/.exec(fileName)?.[1]?.toUpperCase();
  const kind = extension ?? (mimeType.split("/")[1] ?? "Datei").toUpperCase();
  return joinParts(kind, fileSize(Math.round((encodedSize * 3) / 4)));
}

/** One sentence for a mail action that failed; null where a lock card says it instead (no login, a refused login). */
export function failureText(failure: MailFailure): string | null {
  switch (failure.kind) {
    case "login-failed": {
      const { attempt } = failure;
      if (attempt.kind === "refused")
        return attempt.reason === "rejected" ? null : "Der Uni-Login pausiert gerade. Versuch es später noch einmal.";
      switch (attempt.outcome.kind) {
        case "rejected":
        case "missing-credentials":
          return null;
        case "unavailable":
          return "Der Mailserver der Uni ist gerade nicht erreichbar.";
        default:
          return "Der Mailserver hat bei der Anmeldung unerwartet geantwortet. Versuch es später noch einmal.";
      }
    }
    case "unavailable":
      return "Der Mailserver der Uni ist gerade nicht erreichbar.";
    case "unknown":
      return "Der Mailserver hat anders geantwortet als erwartet. Versuch es später noch einmal.";
    case "not-found":
      return "Diese Mail ist nicht mehr im Postfach.";
    case "too-large":
      return `Das ist zu groß für die App (${fileSize(failure.bytes)}).`;
    case "recipients-refused":
      return `Diese Adressen nimmt der Mailserver nicht an: ${failure.addresses.join(", ")}. Die Mail ist nicht verschickt.`;
    case "refused":
      return `Der Mailserver hat die Mail abgelehnt (${failure.code}). Sie ist nicht verschickt.`;
  }
}

/** The field's text for addresses a reply fills in; a name with a comma or bracket is quoted, so the field reads back the same. */
export function addressField(addresses: readonly MailAddress[]): string {
  return addresses
    .map((a) => {
      const name = a.name?.trim();
      if (!name) return a.address;
      return /[,;<>"()]/.test(name) ? `"${name.replace(/["\\]/g, "")}" <${a.address}>` : `${name} <${a.address}>`;
    })
    .join(", ");
}

/** "Am Mittwoch, 11. November 2026, 14:05 schrieb Erika Musterfrau:" over the quoted text of a reply. */
export function replyIntro(receivedAt: number, from: MailAddress | null): string {
  return `Am ${mailTime(receivedAt)} schrieb ${from ? personOf(from) : "jemand"}:`;
}

/** The quoted original under a reply: the intro line, then every line with "> ". */
export function quoted(intro: string, text: string): string {
  return `${intro}\n${text
    .split("\n")
    .map((line) => (line ? `> ${line}` : ">"))
    .join("\n")}`;
}

/** The forwarded original under a new text: its head lines, then its text as it was. */
export function forwarded(
  head: { from: MailAddress | null; to: readonly MailAddress[]; subject: string; receivedAt: number },
  text: string,
): string {
  return [
    "-------- Weitergeleitete Nachricht --------",
    `Betreff: ${head.subject}`,
    `Datum: ${mailTime(head.receivedAt)}`,
    `Von: ${head.from ? fullAddress(head.from) : ""}`,
    `An: ${addressField(head.to)}`,
    "",
    text,
  ].join("\n");
}

/** An attachment's file the system cleared while the mail was open: the next open (a tap on iOS) loads it again. */
export const attachmentGoneText = (desktop: boolean): string =>
  `Der Anhang ist nicht mehr auf diesem Gerät. ${desktop ? "Öffne ihn noch einmal" : "Tippe ihn noch einmal an"}, um ihn neu zu laden.`;
