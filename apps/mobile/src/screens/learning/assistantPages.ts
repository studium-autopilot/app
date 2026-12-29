/** What an assistant did to the student's own pages, as parts of the line „Von deinem Assistenten …“ (`assistantLine.ts`). */
import { MAX_BOARDS } from "@studium-autopilot/core";
import type { AssistantChange } from "../../state/assistantChanges";
import { count, plural } from "../../ui/text";

/** Nobody is named: another assistant may have changed it on another device, as well as the student. */
export const pagesStay = (kept: number): string =>
  `${count(kept, "Seite", "Seiten")} ${plural(kept, "wurde", "wurden")} seitdem geändert, ${plural(kept, "sie bleibt", "sie bleiben")}`;

/** `records`: those shown, newest first. A page is named once, by its latest title, however many changes touched it. */
export function pageParts(records: readonly AssistantChange[]): (string | null)[] {
  const changes = records.flatMap((record) => record.page ?? []);
  const pages = [...new Set(changes.map((change) => change.id))].map((id) => {
    const own = changes.filter((change) => change.id === id);
    const added = own.reduce((sum, change) => sum + change.added.length, 0);
    const title = `„${own[0]?.title ?? ""}“`;
    const entries = count(added, "Eintrag", "Einträge");
    if (!own.some((change) => change.after)) return `${entries} auf ${title} ergänzt`;
    return `Seite ${title} geändert${added ? `, ${entries} ergänzt` : ""}`;
  });
  const left = (how: AssistantChange["pageLeft"]) => records.filter((record) => record.pageLeft === how).length;
  const gone = left("gone");
  const kept = left("kept");
  const missed = records.reduce((sum, record) => sum + (record.entriesMissed ?? 0), 0);
  return [
    ...pages,
    gone ? `${count(gone, "Seite", "Seiten")} gab es schon nicht mehr` : null,
    kept ? pagesStay(kept) : null,
    left("full") ? `kein Platz für eine neue Seite (höchstens ${MAX_BOARDS})` : null,
    missed ? `${count(missed, "Eintrag passte", "Einträge passten")} nicht auf die Seite` : null,
  ];
}
