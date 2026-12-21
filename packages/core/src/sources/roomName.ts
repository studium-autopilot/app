/**
 * One form for a room, whichever source wrote it: the building, then the room ("Kupferbau, Hörsaal 24"), as Alma and Kontakte
 * & Orte write it. The central data writes "Hörsaal 24 (Kupferbau)", other pages "Hörsaal 24, Kupferbau", "Kupferbau HS 24" or
 * "Kupferbau - Hörsaal 24"; one week showed two of these side by side (review o2). "HS" before a number is written out: a
 * narrow week box shortens it again (`roomForm` in the app). Only a part that reads as a building moves to the front; anything else
 * ("Hörsaal 1 (hybrid)", "Raum 3 (2. OG)", "online per Zoom", "Raum folgt", an address) stays as written.
 */
const NUMBERED = "(?:Hörsaal|HS|Raum|Seminarraum|Übungsraum|Sitzungsraum|PC-Pool)";
/** A room: a room word with its number ("Hörsaal 24", "Raum 037", "Seminarraum 0.02"), or one known by its name. */
const ROOM = new RegExp(`^(?:${NUMBERED}\\s+\\S*\\d\\S*|Audimax|Festsaal)$`, "i");
/** "Kupferbau HS 25", "Hörsaal 24 Kupferbau": a building beside a room without a separator. */
const BUILDING_FIRST = new RegExp(`^(.+?)\\s+(${NUMBERED}\\s+\\S*\\d\\S*)$`, "i");
const ROOM_FIRST = new RegExp(`^(${NUMBERED}\\s+\\S*\\d\\S*)\\s+(.+)$`, "i");
/** Words that say how or where in a building, never which building. */
const NOT_A_BUILDING =
  /^(?:online|zoom|hybrid|livestream|stream|webex|teams|og|eg|ug|dg|barrierefrei|und|oder|bzw|mit|ohne)$/i;

const isRoom = (part: string) => ROOM.test(part);

/**
 * A building's name: one to four words, each capitalised ("Neue Aula", "Kupferbau") or a number after the first ("Beispielhaus
 * 2"), none of them a word that only says how or where inside ("2. OG", "hybrid", "+ Zoom", "und online").
 */
function isBuilding(part: string): boolean {
  const words = part.split(" ");
  return (
    words.length <= 4 &&
    !isRoom(part) &&
    words.every(
      (word, i) =>
        (/^\p{Lu}[\p{L}.-]*$/u.test(word) || (i > 0 && /^\d+[a-z]?$/.test(word))) &&
        !NOT_A_BUILDING.test(word.replace(/\.$/, "")),
    )
  );
}

export function roomName(room: string): string {
  const text = room.replace(/\s+/g, " ").trim();
  return buildingFirst(text).replace(/\bHS (?=\d)/g, "Hörsaal ");
}

function buildingFirst(text: string): string {
  const bracket = /^(.+?) ?\(([^()]+)\)$/.exec(text);
  if (bracket)
    return isRoom(bracket[1]!) && isBuilding(bracket[2]!.trim()) ? `${bracket[2]!.trim()}, ${bracket[1]}` : text;
  const comma = /^(.+?) ?, ?(.+)$/.exec(text);
  if (comma) return isRoom(comma[1]!) && isBuilding(comma[2]!) ? `${comma[2]}, ${comma[1]}` : text;
  const dash = /^(.+?) [-–] (.+)$/.exec(text);
  if (dash) {
    if (isRoom(dash[2]!) && isBuilding(dash[1]!)) return `${dash[1]}, ${dash[2]}`;
    if (isRoom(dash[1]!) && isBuilding(dash[2]!)) return `${dash[2]}, ${dash[1]}`;
    return text;
  }
  const building = BUILDING_FIRST.exec(text);
  if (building && isBuilding(building[1]!)) return `${building[1]}, ${building[2]}`;
  const after = ROOM_FIRST.exec(text);
  return after && isBuilding(after[2]!) ? `${after[2]}, ${after[1]}` : text;
}
