/**
 * What the student does with a mail: delete it and take that back, mark it unread, flag it. The lists change at once and
 * change back when the server didn't do it; the result says what to tell the student (`mailFailureText.ts`).
 */
import type { Mailbox, MailFlag, MailResult, MailSummary, MailUndo } from "@studium-autopilot/uni";
import { insertMail, isCurrent, knownMail, outdated, replaceMail, touch, type Places } from "./mailSession";

/** A deleted mail as "Rückgängig" needs it: its place in the trash, itself, and the lists it stood in. */
export interface Deleted {
  undo: MailUndo;
  mail: MailSummary;
  places: Places;
}

/** The mailbox's answer; a throw (the connection gone mid-answer) reads as an outage. */
const answer = <T>(work: Promise<MailResult<T>>): Promise<MailResult<T>> =>
  work.catch(() => ({ kind: "unavailable", error: null }));

/** Moves the mail to the trash; `Deleted` for taking it back, null where the server doesn't say where it lies. */
export async function deleteMail(mailbox: Mailbox, mail: MailSummary): Promise<MailResult<Deleted | null>> {
  touch(mailbox);
  const places = replaceMail(mail, null);
  const result = await answer(mailbox.remove(mail));
  if (!isCurrent(mailbox)) return result.kind === "ok" ? { kind: "ok", value: null } : result;
  if (result.kind === "ok" || result.kind === "not-found") {
    // Again: a list the server answered before the mail left may have brought it back.
    replaceMail(mail, null);
    if (result.kind === "not-found") outdated(mail.folder);
    else return { kind: "ok", value: result.value && { undo: result.value, mail: places.mail ?? mail, places } };
    return result;
  }
  if (places.mail) insertMail(places.mail, places);
  if (result.kind === "interrupted") outdated(mail.folder);
  return result;
}

export async function restoreMail(mailbox: Mailbox, deleted: Deleted): Promise<MailResult<null>> {
  touch(mailbox);
  const result = await answer(mailbox.takeBack(deleted.undo));
  if (result.kind !== "ok") {
    if (isCurrent(mailbox)) outdated(deleted.mail.folder);
    return result;
  }
  if (isCurrent(mailbox)) {
    if (result.value) insertMail({ ...deleted.mail, ...result.value }, deleted.places);
    else outdated(deleted.mail.folder);
  }
  return { kind: "ok", value: null };
}

export async function markMail(
  mailbox: Mailbox,
  mail: MailSummary,
  flag: MailFlag,
  on: boolean,
): Promise<MailResult<null>> {
  touch(mailbox);
  replaceMail(mail, { ...mail, [flag]: on });
  const result = await answer(mailbox.mark(mail, flag, on));
  if (!isCurrent(mailbox)) return result;
  if (result.kind === "ok") {
    // Again: the mail, read anew when its page opened, may have come meanwhile and counted as read.
    const now = knownMail(mailbox, mail.folder, mail.uid);
    if (now && now[flag] !== on) replaceMail(now, { ...now, [flag]: on });
    return result;
  }
  if (result.kind === "not-found") {
    replaceMail(mail, null);
    outdated(mail.folder);
  } else replaceMail(mail, { ...mail, [flag]: !on });
  return result;
}
