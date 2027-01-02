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

/** The mail was begun with another Uni-Login than the one the app has now. */
export const OTHER_ACCOUNT_TEXT =
  "Diese Mail hast du mit einem anderen Uni-Login begonnen. Senden oder sichern kannst du sie erst, wenn du wieder damit angemeldet bist.";

/** An attachment of the original (a forward's, a draft's) couldn't be loaded, so nothing was sent or kept. */
export const attachmentLostText = (fileName: string): string =>
  `Der Anhang ${fileName} ließ sich nicht laden. Versuch es noch einmal oder entferne ihn.`;

/** `place`: the folder's name where the mails were to go; null for the trash ("Löschen"). `mails`: how many. */
export function moveFailureText(failure: MailFailure, place: string | null, mails: number): string {
  const many = mails > 1;
  if (failure.kind === "interrupted") {
    const where = place === null ? "im Papierkorb" : `in „${place}“`;
    return `Die Verbindung ist beim ${place === null ? "Löschen" : "Verschieben"} abgebrochen. Ob die ${many ? "Mails" : "Mail"} ${where} ${many ? "liegen" : "liegt"}, siehst du, wenn du das Postfach neu lädst.`;
  }
  if (failure.kind === "not-found")
    return many ? "Diese Mails waren schon nicht mehr hier." : "Diese Mail war schon nicht mehr im Postfach.";
  // The folder is gone since the app listed it: only for the trash does the general sentence say so.
  if (failure.kind === "no-trash" && place !== null)
    return `Nicht verschoben. Der Mailserver findet „${place}“ nicht mehr oder nimmt dort nichts an.`;
  return `Nicht ${place === null ? "gelöscht" : "verschoben"}. ${failureText(failure) ?? LOGIN_REFUSED}`;
}

/** `place`: the name of the folder the mails lie in now. */
export function restoreFailureText(failure: MailFailure, place: string, mails: number): string {
  const [mail, lie] = mails > 1 ? ["Mails", "liegen"] : ["Mail", "liegt"];
  if (failure.kind === "interrupted")
    return `Die Verbindung ist beim Zurückholen abgebrochen. Ob die ${mail} noch in „${place}“ ${lie}, siehst du, wenn du das Postfach neu lädst.`;
  if (failure.kind === "no-trash")
    return `Nicht zurückgeholt, die ${mail} ${lie} in „${place}“. Der Mailserver findet den Ordner von vorher nicht mehr oder nimmt dort nichts an.`;
  return failure.kind === "not-found"
    ? `Die ${mail} ${lie} nicht mehr in „${place}“.`
    : `Nicht zurückgeholt, die ${mail} ${lie} in „${place}“. ${failureText(failure) ?? LOGIN_REFUSED}`;
}

export const markFailureText = (failure: MailFailure): string =>
  failure.kind === "not-found"
    ? "Diese Mail ist nicht mehr im Postfach."
    : `Nicht geändert. ${failureText(failure) ?? LOGIN_REFUSED}`;

/** A draft that didn't reach the drafts folder; the sheet stays open with what was typed. */
export const draftFailureText = (failure: MailFailure): string =>
  failure.kind === "interrupted"
    ? "Die Verbindung ist beim Sichern abgebrochen. Vielleicht liegt der Entwurf trotzdem in Entwürfe: Sieh dort nach, bevor du ihn noch einmal sicherst."
    : `Der Entwurf ist nicht gesichert. ${failureText(failure) ?? LOGIN_REFUSED}`;
