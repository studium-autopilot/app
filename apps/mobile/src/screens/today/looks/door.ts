import type { Door } from "./dayTypes";

const LABELLED = /^(Raum|Hörsaal|HS|Seminarraum|Saal)\s+(.{1,6})$/;
/** Alma's rooms outside the lecture halls: "Hörsaal 0.02 (Altes Lager - AL (Haus am Tor))". */
const IN_BRACKETS = /^(Raum|Hörsaal|HS|Seminarraum|Saal)\s+([^()]{1,18}?)\s*\((.+)\)$/;

/** "Kupferbau, Hörsaal 21" as its door says it; a room of another form keeps its words as the number. */
export function doorOf(room: string | null | undefined): Door | null {
  if (!room) return null;
  const outside = IN_BRACKETS.exec(room);
  if (outside) return { building: outside[3] ?? null, label: labelOf(outside[1]), number: outside[2] ?? room };
  const at = room.lastIndexOf(", ");
  const building = at > 0 ? room.slice(0, at) : null;
  const rest = at > 0 ? room.slice(at + 2) : room;
  const match = LABELLED.exec(rest);
  if (!match) return { building, label: null, number: rest };
  return { building, label: labelOf(match[1]), number: match[2] ?? rest };
}

const labelOf = (word: string | undefined) => (word === "HS" ? "Hörsaal" : (word ?? null));

/** Lecture halls are known by their number; a "Raum 037" is in every building, so it never stands without its own. */
export const needsBuilding = ({ label, building }: Door) => building !== null && label !== "Hörsaal";

/** The room alone for a narrow box: "HS 21", "Raum 037", "online". */
export function doorShort({ label, number }: Door): string {
  return label === "Hörsaal" ? `HS ${number}` : label ? `${label} ${number}` : number;
}
