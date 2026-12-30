/**
 * The Postfach's search: the server looks through the whole folder, in sender, recipients, subject and text. Where it can't be
 * asked, the loaded mails are searched by what the app has of them, and the page says that this is only part.
 */
import type { Mailbox, MailFilter, MailFolder, MailSummary } from "@studium-autopilot/uni";
import { merged, passes } from "./mailLists";
import { loadPreviews } from "./mailPreviews";
import { adopt, isCurrent, PAGE, touch } from "./mailSession";
import { clearSearch, EMPTY_VIEW, folderView, searchState, setSearch } from "./mailStore";

/** One letter would find nearly every mail. */
const MIN_CHARS = 2;
/** The server is asked once the student stops typing for this long. */
export const TYPING_MS = 450;

let timer: ReturnType<typeof setTimeout> | null = null;
/** A search is with the server; what is typed meanwhile is asked for after it, only the newest. */
let asking = false;

/** The field's text changed, or the folder it searches, or the filter. */
export function searchFor(mailbox: Mailbox, folder: MailFolder, text: string, filter: MailFilter | null = null): void {
  adopt(mailbox);
  const words = text.trim();
  const before = searchState();
  if (before.hits && before.text.trim() === words && before.folder === folder && before.filter === filter)
    return setSearch({ ...before, text });
  if (timer) clearTimeout(timer);
  timer = null;
  if (words.length < MIN_CHARS)
    return text ? setSearch({ text, folder, filter, hits: null, loadedOnly: false }) : clearSearch();
  setSearch({ text, folder, filter, hits: { ...EMPTY_VIEW, loading: "first" }, loadedOnly: false });
  timer = setTimeout(() => {
    timer = null;
    void ask(mailbox);
  }, TYPING_MS);
}

/** Asks again after a failure: a pull. */
export function searchAgain(mailbox: Mailbox): Promise<void> {
  const search = searchState();
  if (!search.hits) return Promise.resolve();
  setSearch({ ...search, hits: { ...search.hits, loading: "first" } });
  return ask(mailbox);
}

async function ask(mailbox: Mailbox): Promise<void> {
  if (asking) return;
  asking = true;
  try {
    for (;;) {
      const asked = searchState();
      if (!isCurrent(mailbox) || asked.hits?.loading !== "first") return;
      touch(mailbox);
      const result = await mailbox
        .search(asked.folder, asked.text, { count: PAGE, filter: asked.filter })
        .catch(() => ({ kind: "unavailable", error: null }) as const);
      if (!isCurrent(mailbox)) return;
      const now = searchState();
      if (now.text.trim() !== asked.text.trim() || now.folder !== asked.folder || now.filter !== asked.filter) {
        // Typed on: its timer asks, or it ran out while this search was with the server.
        if (timer) return;
        continue;
      }
      if (result.kind === "ok") {
        const { mails, total, older } = result.value;
        setSearch({ ...now, hits: { ...EMPTY_VIEW, mails: merged([], mails), total, older }, loadedOnly: false });
        void loadPreviews(mailbox, mails);
      } else if (result.kind === "login-failed") {
        setSearch({ ...now, hits: { ...EMPTY_VIEW, failure: result } });
      } else {
        const loaded = [now.filter, null].flatMap((filter) => folderView(now.folder, filter).mails);
        const mails = inLoaded(merged([], loaded), now.text).filter((mail) => passes(mail, now.filter));
        setSearch({ ...now, hits: { ...EMPTY_VIEW, mails, total: mails.length }, loadedOnly: true });
      }
      return;
    }
  } finally {
    asking = false;
  }
}

/** "Ältere laden" under the hits. */
export async function moreHits(mailbox: Mailbox): Promise<void> {
  const asked = searchState();
  const { hits } = asked;
  if (!hits || hits.loading || hits.older === null) return;
  setSearch({ ...asked, hits: { ...hits, loading: "more" } });
  touch(mailbox);
  const result = await mailbox
    .search(asked.folder, asked.text, { before: hits.older, count: PAGE, filter: asked.filter })
    .catch(() => ({ kind: "unavailable", error: null }) as const);
  const now = searchState();
  // A space typed meanwhile is the same search (`searchFor`), and its hits still wait for this answer.
  const same = now.text.trim() === asked.text.trim() && now.filter === asked.filter;
  if (!isCurrent(mailbox) || now.hits?.loading !== "more" || !same) return;
  if (result.kind !== "ok") return setSearch({ ...now, hits: { ...now.hits, loading: null, failure: result } });
  const { mails, total, older } = result.value;
  setSearch({
    ...now,
    hits: { ...now.hits, mails: merged(now.hits.mails, mails), total, older, loading: null, failure: null },
  });
  void loadPreviews(mailbox, mails);
}

/** The loaded mails that hold every word in a name, an address or the subject. */
export function inLoaded(mails: readonly MailSummary[], text: string): readonly MailSummary[] {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  return mails.filter((mail) => {
    const people = [mail.from, ...mail.to].flatMap((a) => (a ? [a.name ?? "", a.address] : []));
    const all = [...people, mail.subject].join("\n").toLowerCase();
    return words.every((word) => all.includes(word));
  });
}
