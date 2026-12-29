/** The mails picked in "Auswählen", bound to the list they were picked in. Pure; `MailboxPage.tsx` keeps them. */
import type { MailFilter, MailFolder } from "@studium-autopilot/uni";
import { viewKey } from "./mailStore";

/** Which list: its folder, its filter and what is searched for in it. */
export const listKey = (folder: MailFolder, filter: MailFilter | null, search: string): string =>
  `${viewKey(folder, filter)}\n${search.trim()}`;

export interface Picks {
  list: string;
  /** By `mailKey`: a number alone means another mail in another folder. */
  mails: ReadonlySet<string>;
}

/**
 * The picks in the list shown now; null where nothing is being picked. The list can change without the page's own buttons (a
 * search started from the open mail), and a mail nobody picked must not be deleted with the others.
 */
export const picksIn = (picks: Picks | null, list: string): ReadonlySet<string> | null =>
  picks?.list === list ? picks.mails : null;
