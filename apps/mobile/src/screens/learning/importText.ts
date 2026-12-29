/** The words of the two import sheets (plain text, Obsidian): what an import would add, change and leave out. */
import type { ImportPreview, ObsidianImportPreview } from "../../state/learning";
import { count, joinParts, plural } from "../../ui/text";

/** "3 neu · 1 aktualisiert · 0 unverändert" */
export function importCounts(preview: Pick<ImportPreview, "added" | "updated" | "unchanged">): string {
  return joinParts(`${preview.added} neu`, `${preview.updated} aktualisiert`, `${preview.unchanged} unverändert`);
}

/** Under the first twelve warnings: "und 3 weitere Hinweise". */
export function moreWarnings(more: number): string {
  return `und ${count(more, "weiterer Hinweis", "weitere Hinweise")}`;
}

/** The files picked: "2 Stapel-Dateien · 1 Lernstand-Datei". */
export function obsidianFiles(decks: number, logs: number): string {
  return joinParts(count(decks, "Stapel-Datei", "Stapel-Dateien"), count(logs, "Lernstand-Datei", "Lernstand-Dateien"));
}

/** "2 Stapel (1 neu) · 40 Karten neu · 3 aktualisiert" */
export function obsidianCounts(
  preview: Pick<ObsidianImportPreview, "decks" | "newDecks" | "added" | "updated">,
): string {
  return joinParts(
    `${count(preview.decks, "Stapel", "Stapel")} (${preview.newDecks} neu)`,
    `${count(preview.added, "Karte", "Karten")} neu`,
    `${preview.updated} aktualisiert`,
  );
}

/** Log lines the import leaves out: "2 Einträge im Lernstand gehören zu keiner Karte und bleiben weg." */
export function skippedEntries(skipped: number): string {
  return `${count(skipped, "Eintrag", "Einträge")} im Lernstand ${plural(skipped, "gehört", "gehören")} zu keiner Karte und ${plural(skipped, "bleibt", "bleiben")} weg.`;
}
