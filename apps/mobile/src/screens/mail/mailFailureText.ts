/**
 * What went wrong with a mail as a plain sentence, and what the student can do about it. A server's code never shows.
 */
import type { MailFailure } from "@studium-autopilot/uni";
import { fileSize } from "../../ui/text";

const LOGIN_REFUSED = "Die Uni hat deinen Uni-Login abgelehnt.";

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
    case "interrupted":
      return "Die Verbindung zum Mailserver ist abgebrochen.";
    case "not-found":
      return "Diese Mail ist nicht mehr im Postfach.";
    case "no-trash":
      return "Der Mailserver nennt keinen Papierkorb, und endgültig löscht die App keine Mail.";
    case "too-large":
      return `Das ist zu groß für die App (${fileSize(failure.bytes)}).`;
    // Only sending is refused, and `sendFailureText` says it.
    case "unknown":
    case "recipients-refused":
    case "refused":
      return "Der Mailserver hat anders geantwortet als erwartet. Versuch es später noch einmal.";
  }
}

const NOT_SENT = "Die Mail ist nicht verschickt:";

/** Codes about the address at "Von" (`smtpSubmit.ts`): not the student's own, malformed, or its domain unknown. */
const ABOUT_SENDER = /^553\b|\b5\.1\.[78]\b/;

/** Why a mail wasn't sent and what helps. The sheet keeps everything typed. */
export function sendFailureText(failure: MailFailure): string {
  switch (failure.kind) {
    case "recipients-refused": {
      const [first = "", ...more] = failure.addresses;
      return more.length
        ? `${NOT_SENT} Der Mailserver nimmt diese Adressen nicht an: ${failure.addresses.join(", ")}. Prüf, ob sie richtig geschrieben sind.`
        : `${NOT_SENT} Der Mailserver nimmt die Adresse ${first} nicht an. Prüf, ob sie richtig geschrieben ist.`;
    }
    case "too-large":
      return `${NOT_SENT} Sie ist dem Mailserver zu groß. Entferne einen Anhang und sende sie noch einmal.`;
    case "refused":
      return ABOUT_SENDER.test(failure.code)
        ? `${NOT_SENT} Der Mailserver nimmt die Adresse bei Von nicht an. Trag dort deine Uni-Adresse ein.`
        : `${NOT_SENT} Der Mailserver hat sie abgelehnt, vielleicht wegen ihres Inhalts oder eines Anhangs. Ändere den Text oder entferne Anhänge und sende sie noch einmal.`;
    case "unavailable":
      return failure.error === null
        ? `${NOT_SENT} Der Mailserver nimmt gerade keine Mails an. Versuch es in ein paar Minuten noch einmal.`
        : `${NOT_SENT} Der Mailserver ist nicht erreichbar. Prüf deine Internetverbindung und sende sie noch einmal.`;
    case "interrupted":
      return "Die Verbindung ist beim Senden abgebrochen. Vielleicht ist die Mail trotzdem angekommen: Frag nach, bevor du sie noch einmal sendest.";
    default:
      return `${NOT_SENT} ${failureText(failure) ?? LOGIN_REFUSED}`;
  }
}

/** A forwarded mail's attachment couldn't be loaded, so nothing was sent. */
export const attachmentLostText = (fileName: string): string =>
  `${NOT_SENT} Der Anhang ${fileName} ließ sich nicht laden. Sende sie noch einmal oder entferne ihn.`;

export const deleteFailureText = (failure: MailFailure): string =>
  failure.kind === "interrupted"
    ? "Die Verbindung ist beim Löschen abgebrochen. Ob die Mail im Papierkorb liegt, siehst du, wenn du das Postfach neu lädst."
    : failure.kind === "not-found"
      ? "Diese Mail war schon nicht mehr im Postfach."
      : `Nicht gelöscht. ${failureText(failure) ?? LOGIN_REFUSED}`;

export const restoreFailureText = (failure: MailFailure): string =>
  failure.kind === "not-found"
    ? "Die Mail liegt nicht mehr im Papierkorb."
    : `Nicht zurückgeholt, die Mail liegt im Papierkorb deines Uni-Postfachs. ${failureText(failure) ?? LOGIN_REFUSED}`;

export const markFailureText = (failure: MailFailure): string =>
  failure.kind === "not-found"
    ? "Diese Mail ist nicht mehr im Postfach."
    : `Nicht geändert. ${failureText(failure) ?? LOGIN_REFUSED}`;
