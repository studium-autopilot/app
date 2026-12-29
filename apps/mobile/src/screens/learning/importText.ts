/** The words of the import sheet: what an import would add and change, and what it leaves out. */
import type { ImportPreview } from "../../state/learning";
import { count, joinParts } from "../../ui/text";

/** "3 neu · 1 aktualisiert · 0 unverändert" */
export function importCounts(preview: Pick<ImportPreview, "added" | "updated" | "unchanged">): string {
  return joinParts(`${preview.added} neu`, `${preview.updated} aktualisiert`, `${preview.unchanged} unverändert`);
}

/** Under the first twelve warnings: "und 3 weitere Hinweise". */
export function moreWarnings(more: number): string {
  return `und ${count(more, "weiterer Hinweis", "weitere Hinweise")}`;
}
