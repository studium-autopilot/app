/**
 * The facts a student looks for in an item's properties, read from ILIAS's words, so a folded row can say them: a forum's unread
 * posts ("Beiträge (Ungelesen): 4 (1)": 4 posts, 1 unread), a group's last day to join ("Anmeldungsende: 30. Apr 2027, 00:00"),
 * its free places ("Freie Plätze: 37") and an exercise's deadline ("Abgabetermin: Heute, 12:00"). Measured on Ovidius on
 * 09.11.2026 (`fixtures/ilias-pages/course-objects.html`). The properties themselves stay as they are; these are only read.
 */
import type { IsoDate } from "@studium-autopilot/core";
import { parseIliasDate } from "../ilias/values";

export interface ItemFacts {
  unread: number | null;
  joinUntil: IsoDate | null;
  freePlaces: number | null;
  /** The submission deadline's day, "Heute" and "Morgen" read against the listing's day (a stored "Heute" stays that day). */
  dueOn: IsoDate | null;
}

/** `listedOn`: the day of the listing, for "Heute", "Morgen" and "Gestern". */
export function itemFacts(properties: readonly string[], listedOn: IsoDate): ItemFacts {
  const facts: ItemFacts = { unread: null, joinUntil: null, freePlaces: null, dueOn: null };
  for (const property of properties) {
    const unread = /^Beiträge \(Ungelesen\):\s*\d+\s*\((\d+)\)/.exec(property);
    if (unread) facts.unread = Number(unread[1]);
    const until = /^Anmeldungsende:\s*(.+)$/.exec(property);
    if (until?.[1]) facts.joinUntil = parseIliasDate(until[1], listedOn)?.date ?? null;
    const due = /^Abgabetermin:\s*(.+)$/.exec(property);
    if (due?.[1]) facts.dueOn = parseIliasDate(due[1], listedOn)?.date ?? null;
    const free = /^Freie Plätze:\s*(\d+)/.exec(property);
    if (free) facts.freePlaces = Number(free[1]);
  }
  return facts;
}
