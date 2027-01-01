/**
 * Changing mails in the Postfach's lists: every list of the folder and the search's hits at once, with their counts, so a list is
 * right when it comes back. What the server did or didn't do about it is `mailChanges.ts`.
 */
import type { MailFilter, MailFolder, MailRef, MailSummary } from "@studium-autopilot/uni";
import {
  folderView,
  mailKey,
  mailStore,
  searchState,
  setView,
  updateStore,
  viewKey,
  viewsOf,
  type FolderView,
  type SearchState,
} from "./mailStore";

type Named = Pick<MailRef, "folder" | "uid">;

export const isMail = (ref: Named) => (mail: Named) => mail.uid === ref.uid && mail.folder === ref.folder;

export const passes = (mail: MailSummary, filter: MailFilter | null): boolean =>
  filter === "unread" ? !mail.seen : filter === "flagged" ? mail.flagged : true;

/** By arrival: a mail taken back from the trash gets a new, high UID but stands where it stood. */
export function merged(shown: readonly MailSummary[], more: readonly MailSummary[]): readonly MailSummary[] {
  const byUid = new Map([...more, ...shown].map((mail) => [mail.uid, mail]));
  return [...byUid.values()].sort((a, b) => b.receivedAt - a.receivedAt || b.uid - a.uid);
}

/** Which lists held a mail, so it comes back to those and no other. */
export interface Places {
  /** The mail as the lists had it; null where none did. */
  mail: MailSummary | null;
  filters: readonly (MailFilter | null)[];
  /** The search it was a hit of. */
  hits: Pick<SearchState, "text" | "filter"> | null;
}

const count = (value: number | null, by: number) => (value === null ? null : Math.max(0, value + by));

/** The mail as any list has it. */
export function known(ref: Named): MailSummary | null {
  for (const { view } of viewsOf(ref.folder)) {
    const mail = view.mails.find(isMail(ref));
    if (mail) return mail;
  }
  return searchState().hits?.mails.find(isMail(ref)) ?? null;
}

/**
 * Puts `next` in the mail's place in every list that holds it (null takes it out), and counts it; where it was. A mail that no
 * longer passes a list's filter (read in "Ungelesen") stays there until the list loads again: it must not vanish under the
 * student who is reading it. The list's total leaves it out all the same, as the server's does.
 *
 * `again`: the same change once more, for lists the server answered before it and that came after. Only those have the mail as it
 * was; the others counted the change already.
 */
export function replaceMail(ref: Named, next: MailSummary | null, again = false): Places {
  const was = known(ref);
  if (!was) return { mail: null, filters: [], hits: null };
  const at = isMail(ref);
  const swap = (mails: readonly MailSummary[]) => mails.flatMap((mail) => (at(mail) ? (next ? [next] : []) : [mail]));
  const views = new Map(mailStore().views);
  const filters: (MailFilter | null)[] = [];
  for (const { filter, view } of viewsOf(ref.folder)) {
    const here = view.mails.find(at);
    if (here) filters.push(filter);
    const before = here ?? (again ? null : was);
    if (!before) continue;
    const passing = (mail: MailSummary | null) => (mail && passes(mail, filter) ? 1 : 0);
    const unread = (mail: MailSummary | null) => (mail && !mail.seen ? 1 : 0);
    views.set(viewKey(ref.folder, filter), {
      ...view,
      mails: here ? swap(view.mails) : view.mails,
      total: count(view.total, passing(next) - passing(before)),
      unseen: count(view.unseen, unread(next) - unread(before)),
    });
  }
  const { search } = mailStore();
  const hit = search.hits?.mails.some(at) ?? false;
  updateStore({
    views,
    ...(hit && search.hits
      ? {
          search: {
            ...search,
            hits: { ...search.hits, mails: swap(search.hits.mails), total: count(search.hits.total, next ? 0 : -1) },
          },
        }
      : {}),
  });
  return { mail: was, filters, hits: hit ? { text: search.text, filter: search.filter } : null };
}

/** Puts a mail back into the lists it was taken from; one loaded again meanwhile isn't doubled. */
export function insertMail(mail: MailSummary, places: Places): void {
  const at = isMail(mail);
  const views = new Map(mailStore().views);
  for (const { filter, view } of viewsOf(mail.folder)) {
    if (view.mails.some(at)) continue;
    const listed = places.filters.includes(filter);
    views.set(viewKey(mail.folder, filter), {
      ...view,
      mails: listed ? merged(view.mails, [mail]) : view.mails,
      total: count(view.total, passes(mail, filter) ? 1 : 0),
      unseen: count(view.unseen, mail.seen ? 0 : 1),
    });
  }
  const { search, previews } = mailStore();
  const { hits } = search;
  // Into the hits it was one of; the same words under another filter find it only where it passes.
  const found = places.hits?.text.trim() === search.text.trim() && search.folder === mail.folder;
  const back =
    found && hits && !hits.mails.some(at) && (places.hits?.filter === search.filter || passes(mail, search.filter));
  // Its first words come back with it, under the number it has now.
  const words = places.mail ? previews.get(mailKey(places.mail)) : undefined;
  updateStore({
    views,
    ...(back
      ? { search: { ...search, hits: { ...hits, mails: merged(hits.mails, [mail]), total: count(hits.total, 1) } } }
      : {}),
    ...(words !== undefined ? { previews: new Map(previews).set(mailKey(mail), words) } : {}),
  });
}

/** The folder's lists may be wrong (a change nobody confirmed): they load again the next time they come into view. */
export function outdated(folder: MailFolder): void {
  for (const { filter } of viewsOf(folder)) setView(folder, filter, { loadedAt: null });
}

/**
 * The student narrows the folder anew: mails that stopped passing since (read, unmarked) no longer stand there, and the server is
 * asked for the ones that came.
 */
export function narrowedAnew(folder: MailFolder, filter: MailFilter): void {
  const view = folderView(folder, filter);
  if (view.loadedAt === null) return;
  const mails = view.mails.filter((mail) => passes(mail, filter));
  setView(folder, filter, { mails, loadedAt: null });
}

/** The server no longer has the mail: no list shows it, and its folder loads again. */
export function mailGone(ref: Named): void {
  replaceMail(ref, null);
  outdated(ref.folder);
}

/** The mail page opened a mail: the server marked it read, and says whether it is flagged; the lists say so too. */
export function markSeen(ref: Named, flagged?: boolean): void {
  const mail = known(ref);
  if (!mail) return;
  const next = { ...mail, seen: true, flagged: flagged ?? mail.flagged };
  if (!mail.seen || next.flagged !== mail.flagged) replaceMail(ref, next);
}

/**
 * The newest page of a folder asked for without the student (`loadFolder`'s "quiet") under the mails already shown: older ones
 * loaded before stay, one missing from the page's range was moved elsewhere. A filtered list keeps what it shows, as
 * `replaceMail` does.
 *
 * `doubtful`: a change nobody confirmed may have taken any of the mails, so only what the server names stays, and in a filtered
 * list what stopped passing here, which it can't name.
 */
export function underNewest(
  view: FolderView,
  page: readonly MailSummary[],
  older: number | null,
  filter: MailFilter | null,
  doubtful: boolean,
): Pick<FolderView, "mails" | "older"> {
  const generation = page[0]?.generation;
  const oldest = Math.min(...page.map((mail) => mail.uid));
  const had = new Set(view.mails.map((mail) => mail.uid));
  // More came than a page holds: "Ältere laden" would go on below the old mails and never reach those in between.
  const gap = older !== null && !page.some((mail) => had.has(mail.uid));
  const kept = view.mails.filter((mail) => {
    if (gap || (generation !== undefined && mail.generation !== generation)) return false;
    if (doubtful || !page.length) return filter !== null && !passes(mail, filter);
    return filter !== null || (older !== null && mail.uid < oldest);
  });
  const goesOn = !doubtful && older !== null && kept.some((mail) => mail.uid < oldest);
  return { mails: merged(page, kept), older: goesOn ? view.older : older };
}

/** The mails beside this one in the list the student opened it from: the hits while they search, else the folder's. */
export function neighbours(
  ref: Named,
  filter: MailFilter | null,
): { newer: MailSummary | null; older: MailSummary | null } {
  const { search, views } = mailStore();
  const mails = [
    search.hits?.mails,
    views.get(viewKey(ref.folder, filter))?.mails,
    views.get(viewKey(ref.folder, null))?.mails,
  ];
  for (const list of mails) {
    const at = list?.findIndex(isMail(ref)) ?? -1;
    if (list && at >= 0) return { newer: list[at - 1] ?? null, older: list[at + 1] ?? null };
  }
  return { newer: null, older: null };
}
