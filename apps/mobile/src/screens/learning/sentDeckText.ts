/**
 * The words of a deck an assistant sent (`DecksScreen`'s row, `SentDeckSheet`): its row, who sent it and when, its module, what
 * Übernehmen adds, the lines read with a remark, and what went wrong. The data comes from
 * `ConnectorSnapshot.decks`; the sentences are here.
 */
import { catalogModule, toBerlin, type IsoDate, type KeptLineCode, type ModuleCode, type ProgrammeCatalog } from "@studium-autopilot/core";
import type { SentDeckContent, SentDeckRow } from "../../state/connector";
import { count, instant, joinParts, shortDate } from "../../ui/format";
import { IMPORT_WARNING_TEXT } from "../../ui/labels";
import { connectionName } from "../settings/assistantText";

/** How many of its cards the sheet shows before Übernehmen. */
export const SAMPLE_NOTES = 5;

export const BROKEN_TEXT = "Dieser Stapel ließ sich nicht öffnen.";

/** Übernehmen or Verwerfen threw (the database): nothing changed, and the sheet stays open to try again. */
export const FAILED_TEXT = { take: "Übernehmen hat nicht geklappt. Versuch es noch einmal.", discard: "Verwerfen hat nicht geklappt. Versuch es noch einmal." } as const;

/** The row's title: the deck's own once opened, else what it is. */
export function sentDeckTitle(row: SentDeckRow): string {
  return row.opened !== null && row.opened !== "broken" ? row.opened.title : "Kartenstapel";
}

/** "von claude.ai · 8 Karten"; the cards once it is open. */
export function sentDeckMeta(row: SentDeckRow): string {
  const cards = row.opened !== null && row.opened !== "broken" ? count(row.opened.cards, "Karte", "Karten") : null;
  return joinParts(row.connection ? `von ${connectionName(row.connection)}` : null, cards);
}

/** "von claude.ai · gesendet heute 14:02 · wartet bis Mo 07.12." */
export function sentDeckLine(row: SentDeckRow, today: IsoDate): string {
  return joinParts(row.connection ? `von ${connectionName(row.connection)}` : null, `gesendet ${since(row.sent, today)}`, `wartet bis ${shortDate(toBerlin(row.expires).date, today)}`);
}

function since(ms: number, today: IsoDate): string {
  return toBerlin(ms).date === today ? `heute ${instant(ms, today)}` : instant(ms, today);
}

/** The module the new deck gets: the one the assistant named when the student's programme has it, else none („ohne Modul“). */
export function sentDeckModule(content: Pick<SentDeckContent, "module">, catalog: ProgrammeCatalog): ModuleCode | null {
  return content.module !== null && catalogModule(catalog, content.module) ? content.module : null;
}

/** "Übernehmen legt einen neuen Stapel mit 8 Karten an.": a sent deck only ever adds, counted in cards as its row and the toast. */
export function sentDeckAdds(content: Pick<SentDeckContent, "cards">): string {
  return `Übernehmen legt einen neuen Stapel mit ${count(content.cards, "Karte", "Karten")} an.`;
}

/** "Zeile 14: an die Antwort darüber angehängt" */
export function keptLine(line: { line: number; code: KeptLineCode }): string {
  return `Zeile ${line.line}: ${IMPORT_WARNING_TEXT[line.code] ?? line.code}`;
}

/** Over the cards shown: all of them, or the first few. */
export function sampleLabel(notes: number): string {
  return notes > SAMPLE_NOTES ? `Die ersten ${SAMPLE_NOTES}` : "Karten";
}

/** After Übernehmen: "Übernommen: 8 Karten." */
export function takenText(cards: number): string {
  return `Übernommen: ${count(cards, "Karte", "Karten")}.`;
}
