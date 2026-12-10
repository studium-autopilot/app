import { SHRINK, UNSEEN, type Face, textWidth } from "./textWidth";
import { syllables } from "./typeset";
import { joinParts } from "./format";

const NO_BREAK_SPACE = String.fromCharCode(0xa0);

/**
 * The fewest letters a piece of a word broken at its syllables keeps on its line: "Jahres- / ab- / schluss" and "Quant. /
 * Metho- / den" left a stray syllable alone (review 17.11.).
 */
export const MIN_PIECE = 4;

/**
 * Text set into lines for a narrow box, so iOS never breaks a word itself (on an English iPhone it broke "Datenanalyse" as
 * "Date-nanalyse"): words fill a line while they fit; a word wider than the line breaks at its German syllables with a hyphen
 * ("Daten-", "analyse"), into the fewest pieces of at least `minPiece` letters each ("Jahres-", "abschluss", never "Jahres-",
 * "ab-", "schluss"; `wordPieces`). Where no such pieces fit the width, the ones that run over it least: a caller
 * that needs the lines within its box checks them (`linesFit`). Widths are estimated per letter of the face (`textWidth`); each
 * line is drawn on its own and may shrink a little to fit (`Txt fit`), so the estimate needn't be exact.
 */
export function boxLines(text: string, width: number, face: Face, keepNumbers = true, minPiece = MIN_PIECE): string[] {
  const fits = (line: string) => textWidth(line, face) <= width;
  // A short word before a number stays with it: "HS 25", "Raum 3", "Raum E02" (`keepNumbers`).
  const kept = keepNumbers ? text.replace(/(^| )(\S{1,4}) (?=\p{Lu}{0,2}\d)/gu, `$1$2${NO_BREAK_SPACE}`) : text;
  const lines: string[] = [];
  let line = "";
  const push = () => {
    if (line) lines.push(line);
    line = "";
  };
  for (const word of kept.split(/ +/).filter(Boolean)) {
    const joined = line ? `${line} ${word}` : word;
    if (fits(joined)) {
      line = joined;
      continue;
    }
    push();
    if (fits(word)) {
      line = word;
      continue;
    }
    // Too wide for a line of its own: its pieces on lines of their own, the last one followed by what fits after it.
    const pieces = wordPieces(word, width, face, minPiece);
    lines.push(...pieces.slice(0, -1));
    line = pieces[pieces.length - 1] ?? "";
  }
  push();
  return lines;
}

/** Every line within `width` (`boxLines` runs over it where a word has no pieces that fit). */
export function linesFit(lines: readonly string[], width: number, face: Face): boolean {
  return lines.every((line) => textWidth(line, face) <= width);
}

/**
 * `word` broken at its syllables, each piece but the last with a hyphen: the fewest pieces within `width` of at least `minPiece`
 * letters each; among those the ones broken at a compound's joint, which German marks with an "s" ("Jahres-", "abschluss";
 * "Rechnungs-", "wesen") or a hyphen of its own, then the longest first pieces, as a line fills ("Jahresab-", "schluss" where
 * "abschluss" doesn't fit). Where none fit, the pieces that run over least.
 */
function wordPieces(word: string, width: number, face: Face, minPiece: number): string[] {
  // A word with a hyphen of its own breaks there too ("Continuous-", "time"), without a second one.
  const parts = word.split(/(?<=-)(?=.)/).flatMap((part) => {
    const own = part.endsWith("-");
    const split = syllables(own ? part.slice(0, -1) : part);
    return own ? [...split.slice(0, -1), `${split[split.length - 1] ?? ""}-`] : split;
  });
  const count = parts.length;
  // From each syllable on: the best way to set the rest, by how far its widest piece runs over, then how many pieces, then how
  // many of its breaks fall at a joint.
  const best: Array<{ pieces: string[]; over: number; joints: number } | null> = Array.from({ length: count + 1 }, () => null);
  best[count] = { pieces: [], over: 0, joints: 0 };
  for (let from = count - 1; from >= 0; from--) {
    for (let to = count; to > from; to--) {
      const rest = best[to];
      const piece = parts.slice(from, to).join("");
      if (!rest || ((piece.match(/\p{L}/gu) ?? []).length < minPiece && to - from < count)) continue;
      const text = to < count && !piece.endsWith("-") ? `${piece}-` : piece;
      const over = Math.max(rest.over, textWidth(text, face) - width, 0);
      const joints = rest.joints + (to < count && /[s-]$/.test(piece) ? 1 : 0);
      const now = best[from];
      const score = [-over, -(rest.pieces.length + 1), joints];
      if (!now || compareScores(score, [-now.over, -now.pieces.length, now.joints]) > 0) best[from] = { pieces: [text, ...rest.pieces], over, joints };
    }
  }
  return best[0]?.pieces ?? [word];
}

/**
 * How a week writes its rooms, longest first. A grid writes every room in one of them, chosen by its columns' width
 * (`roomStyleFor`): neighbours that read "Kupferbau, Hörsaal 21", "Kupferbau, HS 22" and "Hörsaal 9" looked like three kinds of
 * place (review 17.11.). The session sheet keeps the room as it is.
 * - `full`: as the merge wrote it (`roomName`), brackets and all;
 * - `bare`: without what stands in brackets ("Hörsaal 0.02 (VG … (Student Service Center))" → "Hörsaal 0.02");
 * - `short`: "HS" for "Hörsaal", as Obsidian's week writes it ("Kupferbau, HS 21");
 * - `number`: a lecture hall, or a hall known by its name, without its building ("HS 21", "Audimax"); a room numbered within its
 *   building keeps the building ("Brechtbau 037" for "Brechtbau, Raum 037"), one whose word says what it is keeps that word
 *   ("Seminarraum 331": "WiWi Sem Mohl 331" read as one long name), a room named without a number its building ("Kupferbau,
 *   Foyer": "Foyer" alone names no place), a room in a building known by its address keeps its word ("Mohlstraße 36, Raum E02":
 *   "Mohlstraße 36 E02" read as one address).
 */
export const ROOM_STYLES = ["full", "bare", "short", "number"] as const;
export type RoomStyle = (typeof ROOM_STYLES)[number];

/** Halls known by their name alone, as `roomName` knows them. */
const NAMED_HALL = /^(?:Audimax|Festsaal)$/i;

/** `room` written in `style`. */
export function roomForm(room: string, style: RoomStyle): string {
  if (style === "full") return room;
  const bare = withoutBrackets(room);
  if (style === "bare") return bare;
  const short = bare.replace(/\bHörsaal\b/g, "HS");
  const comma = short.lastIndexOf(",");
  if (style === "short" || comma < 0) return short;
  const building = short.slice(0, comma).trim();
  const place = short.slice(comma + 1).trim();
  if (/^HS /.test(place) || NAMED_HALL.test(place)) return place;
  if (!/\d/.test(place)) return short;
  const number = /^Raum (\S*\d\S*)$/.exec(place)?.[1];
  if (number && /\d/.test(building)) return short;
  return number ? `${building} ${number}` : place;
}

/** A room's number within its building: "037", "E 02", "E02", "U006", "0.02", "S320"; not "und 6 weitere Räume". */
const ROOM_NUMBER = /^(?:\p{Lu}{1,2} ?)?\d[\d.]*\p{Ll}?$/u;

/**
 * The forms a box may write `room` in, the grid's first: where a word of it is wider than the box's line, the room takes the
 * next form that keeps every word whole ("Seminarraum E 02" in an iPhone SE's column: "Raum E 02"), never a syllable break
 * ("Brecht- / bau 037", "Seminar- / raum E 02" on the web, review 17.11.). A lecture hall's "HS 25" is the shortest there is.
 * "Raum" stands only before a room's number (`ROOM_NUMBER`): before anything else it read "Raum und 6 weitere Räume" for the
 * central data's "Fakultätssitzungsraum (WiWi Naukler) und 6 weitere Räume" (review 17.11.).
 */
export function roomForms(room: string, style: RoomStyle): string[] {
  const place = roomForm(room, "short");
  const numbered = /^(\S+) (.*\d.*)$/.exec(place.slice(place.lastIndexOf(",") + 1).trim());
  const raum = numbered && numbered[1] !== "HS" && ROOM_NUMBER.test(numbered[2] ?? "") ? `Raum ${numbered[2]}` : "";
  const forms = [roomForm(room, style), roomForm(room, "number"), raum];
  return forms.filter((form, i) => form && forms.indexOf(form) === i);
}

/** The form a box writes `room` in at `width` (`roomForms`): the grid's form where its words fit, or null where none does. */
export function roomFit(room: string, width: number, face: Face, style: RoomStyle): string | null {
  return roomForms(room, style).find((form) => wholeSets(form, width, face).length > 0) ?? null;
}

/**
 * `text` set at `width` with every word whole and every line at the box's size to the eye (`UNSEEN`): at the width, at the most
 * a line may shrink, and with a number on the next line where its word and it are too wide together ("Raum", "037" in an iPhone
 * SE's column; kept together, "Raum 037" ran past the box).
 */
function wholeSets(text: string, width: number, face: Face): string[][] {
  const most = width / UNSEEN;
  return [boxLines(text, width, face), boxLines(text, most, face), boxLines(text, most, face, false)].filter(
    (lines) => !lines.some((line) => line.endsWith("-")) && lines.every((line) => textWidth(line, face) <= most),
  );
}

/**
 * Shorter forms of a module's name, longest first, for a box that can't hold it whole: without what stands in brackets
 * ("Einführung in die Betriebswirtschaftslehre (für Lehramtsstudierende)"), then the title before its subtitle ("Managerial
 * Accounting: Control Systems, …" → "Managerial Accounting"). A short name ("Mathe") is its only form.
 */
export function nameForms(name: string): string[] {
  const bare = withoutBrackets(name);
  const main = bare.split(/: | [-–] /)[0]?.trim() ?? bare;
  const forms = [name, bare, main];
  return forms.filter((form, i) => form && forms.indexOf(form) === i);
}

/** The text without what stands in brackets, nested ones too ("Hörsaal 0.02 (VG … (Student Service Center))" → "Hörsaal 0.02"). */
function withoutBrackets(text: string): string {
  let rest = text;
  // Innermost brackets first, until none is left.
  while (/\([^()]*\)/.test(rest)) rest = rest.replace(/\s*\([^()]*\)/g, "");
  return rest.trim();
}

/** Words a shortened name never ends on: it would read as cut. */
const DANGLING = /^(in|im|der|die|das|des|den|dem|und|für|von|vom|zur|zum|mit|auf|an|am|the|of|and|for|on|to|with|a|&|[-–:,])$/i;

/**
 * The beginning of a name too long for the lines a box has, in whole words, never ending on "und" or on half a word: a syllable
 * cut, or the first half of "Wirtschafts- und Sozialforschung" ("Advanced Topics in Data Science in Business and Economics" in
 * three lines: "Advanced", "Topics in", "Data"). The last resort where no form fits and the hours grow no further
 * (`crowdedScale`). A word may run over two lines at a syllable ("Jahres-", "abschluss"), but never stop there: where not even
 * the first word fits whole, nothing ("Jahresab-" alone in a 45-minute box read as a fragment, review 17.11.), and the caller
 * says what else names the module. No "…" (Philip, 11.11.); the session sheet has the whole name. Words break into pieces of
 * `minPiece` letters at least (`boxLines`).
 */
export function nameHead(name: string, width: number, face: Face, max: number, minPiece = MIN_PIECE): string[] {
  const forms = nameForms(name);
  const wide = width / SHRINK;
  const all = boxLines(forms[forms.length - 1] ?? name, wide, face, true, minPiece).slice(0, Math.max(1, max));
  // A piece wider than the box (a word with no pieces that fit) ends what can be shown.
  const over = all.findIndex((line) => textWidth(line, face) > wide);
  const lines = (over < 0 ? all : all.slice(0, over)).map((line) => line.split(" "));
  for (;;) {
    const line = lines[lines.length - 1];
    if (!line) return [];
    const word = (line[line.length - 1] ?? "").replace(/[,:]$/, "");
    if (!(DANGLING.test(word) || word.endsWith("-"))) break;
    line.pop();
    if (!line.length) lines.pop();
  }
  return lines.map((line, i) => (i === lines.length - 1 ? line.join(" ").replace(/[,:]$/, "") : line.join(" ")));
}

/**
 * `room` in `style`, set into at most `max` lines, or null: then the box leaves the room to the session sheet. Every line keeps
 * the box's size to the eye (`UNSEEN`): "Neue Aula, Hörsaal 9" came out smaller than the rooms around it (review 17.11.). Its
 * words stay whole, moving to the next line or into a shorter form (`roomFit`), never broken; a set whose number stays with its
 * word wins. With a `kind`, the room with it ahead ("Übung · HS 22", a shared box's line) comes first where it fits: in a shared
 * box nothing else tells a lecture from an exercise (review 17.11.).
 */
export function roomLines(room: string, width: number, face: Face, max: number, style: RoomStyle, kind: string | null = null): string[] | null {
  return roomSet(room, width, face, max, style, kind)?.lines ?? null;
}

/** `roomLines` with its `rank`: 2 with the kind ahead, 1 without. */
export function roomSet(room: string, width: number, face: Face, max: number, style: RoomStyle, kind: string | null = null): { lines: string[]; rank: number } | null {
  if (max <= 0) return null;
  const form = roomFit(room, width, face, style);
  if (!form) return null;
  const forms = kind ? [joinParts(kind, form), form] : [form];
  const sets = forms.flatMap((text, i) =>
    wholeSets(text, width, face)
      .filter((lines) => lines.length <= max)
      .map((lines) => ({ lines, rank: forms.length - i, score: [lines.some((line, at) => at > 0 && /^\d/.test(line)) ? 0 : 1, forms.length - i, -lines.length] })),
  );
  let best: (typeof sets)[number] | null = null;
  for (const set of sets) if (!best || compareScores(set.score, best.score) > 0) best = set;
  return best ? { lines: best.lines, rank: best.rank } : null;
}

/** Lexicographic: the first criterion that differs decides. */
export function compareScores(a: readonly number[], b: readonly number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}
