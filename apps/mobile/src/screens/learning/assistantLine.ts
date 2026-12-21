/**
 * The words of the line „Von deinem Assistenten …“ on Heute, in the Lernplan and, when it deleted decks, under Karteikarten
 * (`AssistantChangesLine`, docs/screens.md › Lernplan, Karteikarten): who sent the changes shown, then what they did, as one meta
 * line. Several changes name every sending
 * connection, as the privacy policy promises; the share is „Alles verstanden nach“, as the settings sheet names it.
 */
import { shownChanges, type AssistantChange, type UndoOutcome } from "../../state/assistantChanges";
import { count, joinParts, plural } from "../../ui/text";
import { connectionName } from "../settings/assistantText";

export interface AssistantLine {
  /** „Von deinem Assistenten (claude.ai)“, „Von claude.ai und chatgpt.com“, or the sentence for a change that didn't open. */
  title: string;
  /** What the changes did; empty when the title says it all. */
  meta: string;
  /** Rückgängig has something to set back. */
  undoable: boolean;
}

const names = (list: readonly string[]) =>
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
  return { title, meta, undoable: rows.length > 0 || opened.some(moved) || decks.length > 0 };
}

/** Whether the records shown at `now` deleted a deck: then the line shows under Karteikarten too. */
export const deletedDecks = (records: readonly AssistantChange[], now: number): boolean =>
  shownChanges(records, now).some((record) => (record.decks?.length ?? 0) > 0);

/** The toast after Rückgängig: what the student changed since stays, and says so; when that was all of it, nothing was undone. */
export function undoToast({ undone, kept, shareKept }: UndoOutcome): string {
  const items = kept + (shareKept ? 1 : 0);
  if (!undone)
    return items
      ? `Nichts rückgängig gemacht. ${plural(items, "Das", "Das alles")} hast du seitdem selbst geändert.`
      : "Nichts rückgängig gemacht.";
  const chapters = kept ? count(kept, "Kapitel", "Kapitel") : null;
  const share = shareKept ? "„Alles verstanden nach“" : null;
  if (!chapters && !share) return "Rückgängig gemacht.";
  const which = [chapters, share].filter((part): part is string => part !== null).join(" und ");
  const stays = chapters && share ? "die bleiben" : plural(kept || 1, "das bleibt", "die bleiben");
  return `Rückgängig gemacht. ${which} hast du seitdem selbst geändert, ${stays}.`;
}
