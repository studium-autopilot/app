/**
 * The first words of the listed mails, read after the list itself so the list never waits for them. A few at a time: a mail the
 * student opens meanwhile waits for one short round at most, not for the whole page.
 */
import type { Mailbox, MailSummary } from "@studium-autopilot/uni";
import { mailKey, mailStore, updateStore, useMailStore } from "./mailStore";

const ROUND = 25;

/** The mails waiting for their words, newest list first; one worker reads them. */
let waiting: MailSummary[] = [];
let reading: Mailbox | null = null;

export async function loadPreviews(mailbox: Mailbox, mails: readonly MailSummary[]): Promise<void> {
  const { previews } = mailStore();
  // Null: they didn't come last time.
  const missing = mails.filter((mail) => (previews.get(mailKey(mail)) ?? null) === null);
  if (!missing.length) return;
  if (reading === mailbox) {
    const queued = new Set(missing.map(mailKey));
    waiting = [...missing, ...waiting.filter((mail) => !queued.has(mailKey(mail)))];
    return;
  }
  // Another login's mails, if any still wait, are none of this one's.
  waiting = missing;
  reading = mailbox;
  try {
    while (waiting.length && mailStore().source === mailbox && reading === mailbox) await readRound(mailbox);
  } finally {
    if (reading === mailbox) {
      reading = null;
      waiting = [];
    }
  }
}

async function readRound(mailbox: Mailbox): Promise<void> {
  const [first] = waiting;
  if (!first) return;
  // One command reads one folder's mails.
  const round = waiting.filter((m) => m.folder === first.folder && m.generation === first.generation).slice(0, ROUND);
  const taken = new Set(round);
  waiting = waiting.filter((mail) => !taken.has(mail));
  const result = await mailbox.previews(round).catch(() => null);
  if (mailStore().source !== mailbox) return;
  const words = result?.kind === "ok" ? result.value : null;
  // The connection is gone: asking for the rest would only fail too.
  if (!words) waiting = [];
  const previews = new Map(mailStore().previews);
  for (const mail of round) previews.set(mailKey(mail), words ? (words.get(mail.uid) ?? "") : null);
  updateStore({ previews });
}

/** A mail's first words: undefined while they are on their way, "" where there are none to show. */
export const usePreview = (mail: MailSummary): string | undefined =>
  useMailStore((s) => {
    const words = s.previews.get(mailKey(mail));
    return words === null ? "" : words;
  });
