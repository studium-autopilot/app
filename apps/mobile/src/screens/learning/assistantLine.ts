/**
 * The words of the line „Von deinem Assistenten …“ on Heute, in the Lernplan and, when it changed cards or deleted decks, under
 * Karteikarten (`AssistantChangesLine`): who sent the changes shown, then what they did, as one meta line (cards: `cardParts`). Several changes name every sending
 * connection, as the privacy policy promises; the share is „Alles verstanden nach“, as the settings sheet names it.
 */
import { shownChanges, type AssistantChange, type UndoOutcome } from "../../state/assistantChanges";
import { count, joinParts, plural } from "../../ui/text";
import { connectionName } from "../settings/assistantText";
import { cardParts } from "./assistantCards";
import { pageParts, pagesStay } from "./assistantPages";

export interface AssistantLine {
  /** „Von deinem Assistenten (claude.ai)“, „Von claude.ai und chatgpt.com“, or the sentence for a change that didn't open. */
  title: string;
  /** What the changes did; empty when the title says it all. */
  meta: string;
  /** Rückgängig has something to set back. */
  undoable: boolean;
}

export const names = (list: readonly string[]) =>
  list.length < 2 ? (list[0] ?? "") : `${list.slice(0, -1).join(", ")} und ${list.at(-1)}`;

/**
 * Who sent what a line shows: „Von deinem Assistenten (claude.ai)“, „Von claude.ai und chatgpt.com“ when several connections did,
 * „Von deinem Assistenten“ when the listing no longer named it. Also the deck line's (`deckArrivalLine.ts`).
 */
export function fromTitle(senders: readonly AssistantChange["from"][]): string {
  const all = [...new Set(senders.map((from) => (from ? connectionName(from) : null)))];
  const known = all.filter((name): name is string => name !== null);
  if (known.length > 1 || (known.length === 1 && all.length > 1)) return `Von ${names(known)}`;
  return known.length ? `Von deinem Assistenten (${known[0]})` : "Von deinem Assistenten";
}

/** The line for the records still shown at `now`; null when there are none. */
export function assistantLine(records: readonly AssistantChange[], now: number): AssistantLine | null {
  const shown = shownChanges(records, now);
  if (!shown.length) return null;
  const opened = shown.filter((record) => !record.broken);
  const broken = shown.length - opened.length;
  if (!opened.length) {
    const which = plural(broken, "Eine Änderung", count(broken, "Änderung", "Änderungen"));
    const title = `${which} deines Assistenten ${plural(broken, "ließ", "ließen")} sich nicht öffnen.`;
    return { title, meta: "", undoable: false };
  }
  const title = fromTitle(shown.map((record) => record.from));
  // A row or share a change wrote unchanged (it already held) isn't news.
  const rows = opened.flatMap((record) => record.rows).filter(([, before, after]) => before !== after);
  const ticked = rows.filter(([, , after]) => after === 1).length;
  const unticked = rows.length - ticked;
  const moved = (record: AssistantChange) => record.share !== undefined && record.share[0] !== record.share[1];
  const share = opened.find(moved)?.share;
  const missing = opened.reduce((sum, record) => sum + record.missing, 0);
  const kept = opened.reduce((sum, record) => sum + record.kept, 0);
  const decks = opened.flatMap((record) => record.decks ?? []);
  const decksGone = opened.reduce((sum, record) => sum + (record.decksGone ?? 0), 0);
  const decksKept = opened.reduce((sum, record) => sum + (record.decksKept ?? 0), 0);
  const meta = joinParts(
    shown.length > 1 ? count(shown.length, "Änderung", "Änderungen") : null,
    ticked ? `${count(ticked, "Kapitel", "Kapitel")} abgehakt` : null,
    unticked ? `${count(unticked, "Haken", "Haken")} entfernt` : null,
    share ? `Alles verstanden nach ${share[1]} %` : null,
    ...cardParts(opened),
    ...pageParts(opened),
    decks.length === 1
      ? `Stapel „${decks[0]?.title ?? ""}“ gelöscht`
      : decks.length
        ? `${count(decks.length, "Stapel", "Stapel")} gelöscht`
        : null,
    decksGone ? `${count(decksGone, "Stapel", "Stapel")} gab es schon nicht mehr` : null,
    decksKept
      ? `${count(decksKept, "Stapel", "Stapel")} hattest du seitdem selbst geändert, ${plural(decksKept, "er bleibt", "sie bleiben")}`
      : null,
    missing ? `${count(missing, "Kapitel", "Kapitel")} nicht mehr in deiner Liste` : null,
    kept ? `${count(kept, "Kapitel", "Kapitel")} hattest du selbst geändert` : null,
    opened.some((record) => record.shareKept) ? "„Alles verstanden nach“ hattest du selbst geändert" : null,
    broken ? `${count(broken, "Änderung", "Änderungen")} ${plural(broken, "ließ", "ließen")} sich nicht öffnen` : null,
  );
  return {
    title,
    meta,
    undoable:
      rows.length > 0 || opened.some(moved) || decks.length > 0 || opened.some((record) => record.cards || record.page),
  };
}

/** Whether the records shown at `now` changed cards or deleted a deck: then the line shows under Karteikarten too. */
export const touchedCards = (records: readonly AssistantChange[], now: number): boolean =>
  shownChanges(records, now).some(
    (record) => (record.decks?.length ?? 0) > 0 || record.cards || record.cardsGone || record.cardsKept,
  );

/** Whether a change shown at `now` was to this page of the student's own: then the line shows there too. */
export const touchedPage = (records: readonly AssistantChange[], id: string, now: number): boolean =>
  shownChanges(records, now).some((record) => record.page?.id === id);

/** The toast after Rückgängig: what the student changed since stays, and says so; when that was all of it, nothing was undone. */
export function undoToast({
  undone,
  kept,
  shareKept,
  cardsKept = 0,
  decksKept = 0,
  pagesKept = 0,
}: UndoOutcome): string {
  const items = kept + (shareKept ? 1 : 0) + cardsKept + decksKept;
  const pages = pagesKept ? ` ${pagesStay(pagesKept)}.` : "";
  // A new card stays also when the student only learnt it.
  const did = cardsKept ? "geändert oder gelernt" : "geändert";
  if (!undone)
    return items
      ? `Nichts rückgängig gemacht. ${plural(items, "Das", "Das alles")} hast du seitdem selbst ${did}.${pages}`
      : `Nichts rückgängig gemacht.${pages}`;
  if (!items) return `Rückgängig gemacht.${pages}`;
  const which = [
    kept ? count(kept, "Kapitel", "Kapitel") : null,
    cardsKept ? count(cardsKept, "Karte", "Karten") : null,
    decksKept ? count(decksKept, "Stapel", "Stapel") : null,
    shareKept ? "„Alles verstanden nach“" : null,
  ].filter((part): part is string => part !== null);
  const stays = items > 1 ? "die bleiben" : cardsKept ? "die bleibt" : decksKept ? "der bleibt" : "das bleibt";
  return `Rückgängig gemacht. ${names(which)} hast du seitdem selbst ${did}, ${stays}.${pages}`;
}
