/**
 * What the student does with mails, one or several of a folder: move them (into the trash too) and take that back, mark them. The
 * lists change at once and change back when the server didn't do it; the result says what to tell the student
 * (`mailFailureText.ts`).
 */
import type { Mailbox, MailFlag, MailFolder, MailResult, MailSummary, MailUndo } from "@studium-autopilot/uni";
import { insertMail, known, outdated, replaceMail, type Places } from "./mailLists";
import { forgetOpened, isCurrent, openedMail, touch } from "./mailSession";
import { mailKey, setView, viewsOf } from "./mailStore";

/** Moved mails as "Rückgängig" needs them: where they lie now, themselves, and the lists they stood in. */
export interface Moved {
  undo: MailUndo;
  mails: readonly { mail: MailSummary; places: Places }[];
}

/** The mailbox's answer; a throw (the connection gone mid-answer) reads as an outage. */
const answer = <T>(work: Promise<MailResult<T>>): Promise<MailResult<T>> =>
  work.catch(() => ({ kind: "unavailable", error: null }));

/**
 * Tells, once a change failed, which of the mails were opened while it ran: the server marked those read, whatever the lists
 * said before.
 */
function openedSince(mailbox: Mailbox, mails: readonly MailSummary[]): () => ReadonlySet<string> {
  const read = (mail: MailSummary) => openedMail(mailbox, mail.folder, mail.uid);
  const before = new Map(mails.map((mail) => [mail, read(mail)]));
  return () =>
    new Set(mails.filter((mail) => read(mail)?.summary.seen && read(mail) !== before.get(mail)).map(mailKey));
}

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
    for (const mail of mails) replaceMail(mail, null, true);
    if (result.kind === "not-found") {
      outdated(first.folder);
      return result;
    }
    outdated(to);
    if (!result.value) return { kind: "ok", value: null };
    const went = new Set(result.value.mails.map((mail) => mail.was));
    // The server stopped half-way, or another device was faster: it knows which are still here.
    if (went.size < mails.length) outdated(first.folder);
    return { kind: "ok", value: { undo: result.value, mails: taken.filter(({ mail }) => went.has(mail.uid)) } };
  }
  for (const { mail, places } of taken) if (places.mail) insertMail({ ...mail, ...places.mail }, places);
  // Some may have gone before it broke off.
  if (result.kind === "interrupted" || result.kind === "unknown") {
    outdated(first.folder);
    outdated(to);
  }
  return result;
}

/** What may have changed on a mail while it lay in the other folder. */
const marksOf = ({ seen, flagged, answered, forwarded }: MailSummary) => ({ seen, flagged, answered, forwarded });

export async function restoreMails(mailbox: Mailbox, moved: Moved): Promise<MailResult<null>> {
  const { undo } = moved;
  touch(mailbox);
  const result = await answer(mailbox.takeBack(undo));
  if (!isCurrent(mailbox)) return result.kind === "ok" ? { kind: "ok", value: null } : result;
  const marks = new Map(
    undo.mails.map(({ was, uid }) => {
      const there = known({ folder: undo.at, uid });
      return [was, there && marksOf(there)];
    }),
  );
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
      insertMail(
        { ...mail, ...marks.get(mail.uid), folder: back.at, generation: back.generation, uid },
        { ...places, mail },
      );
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
  const readSince = openedSince(mailbox, changed);
  for (const mail of changed) replaceMail(mail, { ...mail, [flag]: on });
  const result = await answer(mailbox.mark(changed, flag, on));
  if (!isCurrent(mailbox)) return result;
  if (result.kind === "not-found") {
    for (const mail of changed) replaceMail(mail, null);
    outdated(first.folder);
    return result;
  }
  // Also when it worked: a mail, read anew when its page opened, may have come meanwhile and counted as read.
  const done = result.kind === "ok";
  const opened = readSince();
  for (const mail of changed) {
    const now = known(mail);
    const right = done ? on : !on || (flag === "seen" && opened.has(mailKey(mail)));
    if (now) replaceMail(now, { ...now, [flag]: right }, done);
  }
  return result;
}

/** "Alle als gelesen markieren": the loaded mails at once, the rest of the folder on the server. */
export async function markAllSeen(mailbox: Mailbox, folder: MailFolder, shown: readonly MailSummary[]) {
  const unread = shown.filter((mail) => !mail.seen);
  touch(mailbox);
  const readSince = openedSince(mailbox, unread);
  for (const mail of unread) replaceMail(mail, { ...mail, seen: true });
  const result = await answer(mailbox.markAllSeen(folder));
  if (!isCurrent(mailbox)) return result;
  if (result.kind === "ok") {
    // A list that came meanwhile may have brought them back as unread; those no list had loaded are read now as well.
    for (const mail of result.value) {
      const now = known(mail);
      if (now) replaceMail(now, { ...now, seen: true }, true);
    }
    for (const { filter } of viewsOf(folder))
      setView(folder, filter, { unseen: 0, ...(filter === "unread" ? { mails: [], total: 0, older: null } : {}) });
    return result;
  }
  const opened = readSince();
  for (const mail of unread) if (!opened.has(mailKey(mail))) replaceMail(mail, mail);
  if (result.kind === "interrupted") outdated(folder);
  return result;
}
