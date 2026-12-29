/**
 * What the student does with mails, one or several of a folder: move them (into the trash too) and take that back, mark them. The
 * lists change at once and change back when the server didn't do it; the result says what to tell the student
 * (`mailFailureText.ts`).
 */
import type { Mailbox, MailFlag, MailFolder, MailResult, MailSummary, MailUndo } from "@studium-autopilot/uni";
import { insertMail, known, outdated, replaceMail, type Places } from "./mailLists";
import { forgetOpened, isCurrent, touch } from "./mailSession";
import { setView, viewsOf } from "./mailStore";

/** Moved mails as "Rückgängig" needs them: where they lie now, themselves, and the lists they stood in. */
export interface Moved {
  undo: MailUndo;
  mails: readonly { mail: MailSummary; places: Places }[];
}

/** The mailbox's answer; a throw (the connection gone mid-answer) reads as an outage. */
const answer = <T>(work: Promise<MailResult<T>>): Promise<MailResult<T>> =>
  work.catch(() => ({ kind: "unavailable", error: null }));

/** The mails, all of one folder, into another; `Moved` for taking them back, null where the server doesn't say where they lie. */
export async function moveMails(
  mailbox: Mailbox,
  mails: readonly MailSummary[],
  to: MailFolder,
): Promise<MailResult<Moved | null>> {
  const [first] = mails;
  if (!first) return { kind: "not-found" };
  touch(mailbox);
  for (const mail of mails) forgetOpened(mail);
  const taken = mails.map((mail) => ({ mail, places: replaceMail(mail, null) }));
  const result = await answer(mailbox.move(mails, to));
  if (!isCurrent(mailbox)) return result.kind === "ok" ? { kind: "ok", value: null } : result;
  if (result.kind === "ok" || result.kind === "not-found") {
    // Again: a list the server answered before the mails left may have brought them back.
    for (const mail of mails) replaceMail(mail, null);
    if (result.kind === "not-found") {
      outdated(first.folder);
      return result;
    }
    outdated(to);
    return { kind: "ok", value: result.value && { undo: result.value, mails: taken } };
  }
  for (const { mail, places } of taken) if (places.mail) insertMail({ ...mail, ...places.mail }, places);
  if (result.kind === "interrupted") outdated(first.folder);
  return result;
}

export async function restoreMails(mailbox: Mailbox, moved: Moved): Promise<MailResult<null>> {
  const { undo } = moved;
  touch(mailbox);
  const result = await answer(mailbox.takeBack(undo));
  if (!isCurrent(mailbox)) return result.kind === "ok" ? { kind: "ok", value: null } : result;
  // The list they were moved to may be the one in view.
  if (result.kind === "ok") for (const { uid } of undo.mails) replaceMail({ folder: undo.at, uid }, null);
  outdated(undo.at);
  if (result.kind !== "ok") {
    outdated(undo.from);
    return result;
  }
  const back = result.value;
  if (!back) outdated(undo.from);
  for (const { mail, places } of back ? moved.mails : []) {
    const uid = back?.mails.find((m) => m.was === mail.uid)?.uid;
    if (back && uid !== undefined)
      insertMail({ ...mail, folder: back.at, generation: back.generation, uid }, { ...places, mail });
    else outdated(undo.from);
  }
  return { kind: "ok", value: null };
}

export async function markMails(
  mailbox: Mailbox,
  mails: readonly MailSummary[],
  flag: MailFlag,
  on: boolean,
): Promise<MailResult<null>> {
  const changed = mails.filter((mail) => mail[flag] !== on);
  const [first] = changed;
  if (!first) return { kind: "ok", value: null };
  touch(mailbox);
  for (const mail of changed) replaceMail(mail, { ...mail, [flag]: on });
  const result = await answer(mailbox.mark(changed, flag, on));
  if (!isCurrent(mailbox)) return result;
  if (result.kind === "not-found") {
    for (const mail of changed) replaceMail(mail, null);
    outdated(first.folder);
    return result;
  }
  // Also when it worked: a mail, read anew when its page opened, may have come meanwhile and counted as read.
  for (const mail of changed) {
    const now = known(mail);
    const right = result.kind === "ok" ? on : !on;
    if (now && now[flag] !== right) replaceMail(now, { ...now, [flag]: right });
  }
  return result;
}

/** "Alle als gelesen markieren": the loaded mails at once, the rest of the folder on the server. */
export async function markAllSeen(mailbox: Mailbox, folder: MailFolder, shown: readonly MailSummary[]) {
  const unread = shown.filter((mail) => !mail.seen);
  touch(mailbox);
  for (const mail of unread) replaceMail(mail, { ...mail, seen: true });
  const result = await answer(mailbox.markAllSeen(folder));
  if (!isCurrent(mailbox)) return result;
  if (result.kind === "ok") {
    // A list that came meanwhile may have brought them back as unread; those no list had loaded are read now as well.
    for (const mail of result.value) {
      const now = known(mail);
      if (now && !now.seen) replaceMail(now, { ...now, seen: true });
    }
    for (const { filter } of viewsOf(folder))
      setView(folder, filter, { unseen: 0, ...(filter === "unread" ? { mails: [], total: 0, older: null } : {}) });
    return result;
  }
  for (const mail of unread) replaceMail(mail, mail);
  if (result.kind === "interrupted") outdated(folder);
  return result;
}
