import {
  boxLines,
  compareScores,
  linesFit,
  MIN_PIECE,
  nameForms,
  nameHead,
  roomFit,
  roomSet,
  type RoomStyle,
} from "./boxLines";
import { SHRINK, textWidth, UNSEEN, type Face } from "../text/textWidth";
import { partRuns } from "../text/format";
import { TYPE } from "../tokens/theme";

export interface BoxInput {
  /** The module code, shown where it fits; null where the box shows none (an iPhone's week) or the session has no module. */
  code: string | null;
  /**
   * The module's code where the box shows none (an iPhone's): what the box says where its lines hold no whole word of the name
   * ("B180" where "Jahresab-" stood alone in a 45-minute box, a fragment, review 17.11.).
   */
  lastCode?: string | null;
  /**
   * The code as the student's catalog shortens it where the whole is too wide (`GridItem.shortCode`, `moduleShortCode`: "EC1a"
   * for QDS-EC1a); absent where it stays whole.
   */
  shortCode?: string | null;
  /**
   * The box is shorter than an hour, which grows no hour (`crowdedScale`): its words break into pieces of four letters only,
   * else it says its code. A longer box breaks a word that has no such pieces within its line at shorter ones first ("Sus-",
   * "tainable": the German patterns break "Sustainable" there only), as a shared box does.
   */
  brief?: boolean;
  /** The module's short name, else its title (`moduleShort`). */
  name: string;
  room: string | null;
  /** How the grid writes its rooms, the same in every box (`roomStyleFor`). */
  style: RoomStyle;
  /**
   * What is different this time, in place of the room, longest form first ("Kupferbau, HS 25 statt Neue Aula, HS 10", "Kupferbau,
   * HS 25"; "Fällt aus"; "ab 13.01."). Empty: nothing.
   */
  note: readonly string[];
  /** Bold for an exception, regular for a later start. */
  noteFace: Face;
  /**
   * The note says no room (a session moved to another time): the room follows it, as the box's order has it, where it fits whole
   * in the lines left. Elsewhere (false) the note stands in the room's place ("HS 25 statt HS 10", "Fällt aus"). The moved E210
   * lecture said "16:00 statt 14:00" and nothing of its new room in an iPad Pro box with three lines to spare.
   */
  roomAfterNote?: boolean;
  /** The kind's pill ("Übung", "Tutorium", as the session sheet says it; an iPad's exercise); null: none. */
  kind: string | null;
  /**
   * The box stands beside a box of its own module (a cancelled lecture and the tutorial group chosen at its hour): the kind,
   * which tells the two apart, comes right after the name, ahead of the room ("Jahresab- / schluss / Hörsaal 0.02" beside "B180
   * Jahresab- / schluss / Fällt aus" read as the same, review 17.11.).
   */
  twin?: boolean;
  /** The kind in words ahead of the room on its line, where it fits ("Übung · HS 22": a shared box, `roomSet`). */
  roomKind?: string | null;
  /** Width for text inside the box's padding and edges. */
  width: number;
  /** Lines the box holds. */
  lines: number;
}

export interface BoxContent {
  /** The code heads the box, on a line of its own or with the whole name beside it (`head`). */
  code: boolean;
  /** The code's line says this in its place: the code without its programme's prefix ("EC1a"), where the whole is too wide. */
  shortCode?: string;
  /** The name on the code's line ("B180 Jahresabschluss"); null where it has lines of its own. */
  head: string | null;
  name: string[];
  kind: { label: string; ownLine: boolean } | null;
  note: string[] | null;
  room: string[] | null;
  /** The room after the name's last line, its "·" with it (" · HS 25" after "Mathe"), where no line is left for it. */
  roomInline: string | null;
  /** Lines used. */
  used: number;
  /**
   * The share of the drawn size the box sets its lines at, under 1 only where not even the module's code fits a line at that
   * size (`gridBoxContent`); none: the drawn size.
   */
  size?: number;
}

/**
 * Room a pill takes beside the code: its padding and frame, the gap before it. Measured at the box's text size these keep their
 * points while the pill's word (the caps size, `GridBox`) grows with the text, so at a larger size they count a little wide.
 */
const PILL_CHROME = 9 + 4;
const pillWidth = (label: string) => PILL_CHROME + textWidth(label, "regular", TYPE.caps);

/**
 * What a week box says, chosen by what matters most where its lines run out (Philip, 16.11.: every box names its module, no
 * legend: "There is enough space even on iPhone you just have to use the space well"). In order: the module's name whole (in a
 * shorter form where one exists, `nameForms`); then the change or later start (`note`); then the room, in the grid's form
 * (`style`); then the code; then the longest name form; then the kind (beside a box of its own module right after the name,
 * `twin`). What a box can't hold the sheet a tap opens says. The name is set at German syllables where a word is wider than
 * the box in pieces of four letters at least ("Jahres-", "abschluss"; `boxLines`), and shares the code's line where it fits
 * whole beside it ("B180 Jahresabschluss"). Only where no form of the name fits whole in all the box's lines does it show the
 * name's first whole words, and nothing else (`nameHead`: "Global" for "Global Strategy" in a 45-minute box's one line); where
 * not even the first word fits whole, the module's code alone (`lastCode`: "B180" for "Jahresabschluss" in a 45-minute box's
 * one line), without its programme's prefix where the whole code is too wide and the catalog shortens it ("EC1a", `shortCode`).
 * Never half a word.
 */
export function boxContent(input: BoxInput): BoxContent {
  const {
    code,
    lastCode = null,
    shortCode = null,
    brief = false,
    name,
    room,
    style,
    note,
    noteFace,
    roomAfterNote = false,
    kind,
    width,
    lines,
    twin = false,
    roomKind = null,
  } = input;
  const wide = width / SHRINK;
  const forms = nameForms(name);
  // Each form set at the box's width and at the width a line may shrink to; the second often saves a line ("Jahresab-"). A set
  // whose word has no pieces within the width is no set. Pieces under four letters only for a form that has no other set, and
  // never in a box shorter than an hour (`brief`).
  const setsOf = (from: readonly string[], minPiece: number) =>
    from.flatMap((form) =>
      [boxLines(form, width, "semibold", true, minPiece), boxLines(form, wide, "semibold", true, minPiece)]
        .map((set, shrunk) => ({
          form,
          rank: forms.length - forms.indexOf(form),
          set,
          shrunk,
          pieces: minPiece === MIN_PIECE ? 1 : 0,
        }))
        .filter(({ set, shrunk }) => linesFit(set, shrunk ? wide : width, "semibold")),
    );
  const strict = setsOf(forms, MIN_PIECE);
  const sets = brief
    ? strict
    : [
        ...strict,
        ...setsOf(
          forms.filter((form) => !strict.some((set) => set.form === form)),
          1,
        ),
      ];
  const shownCode =
    code && textWidth(code, "semibold") <= wide
      ? code
      : code && shortCode && shortCode !== code && textWidth(shortCode, "semibold") <= wide
        ? shortCode
        : null;
  const usedShortCode = shownCode !== null && shownCode !== code ? shownCode : undefined;
  const codeWidth = shownCode ? textWidth(shownCode, "semibold") : 0;
  const roomText = room ? roomFit(room, width, "regular", style) : null;
  // The room set for a number of lines, worked out once per box: the candidates below ask the same few again and again.
  const roomSets = new Map<number, ReturnType<typeof roomSet>>();
  const roomIn = (left: number) => {
    if (!room) return null;
    if (!roomSets.has(left)) roomSets.set(left, roomSet(room, width, "regular", left, style, roomKind));
    return roomSets.get(left) ?? null;
  };
  let best: { score: number[]; content: BoxContent } | null = null;
  const offer = (score: number[], content: BoxContent) => {
    if (content.used > lines) return;
    if (!best || compareScores(score, best.score) > 0) best = { score, content };
  };

  for (const { form, rank, set, shrunk, pieces } of sets) {
    const heads: Array<{ code: boolean; head: string | null; name: string[]; codeLine: number | null }> = [
      { code: false, head: null, name: set, codeLine: null },
    ];
    if (shownCode) {
      heads.push({ code: true, head: null, name: set, codeLine: codeWidth });
      const together = `${shownCode} ${form}`;
      if (set.length === 1 && textWidth(together, "semibold") <= (shrunk ? wide : width))
        heads.push({ code: true, head: form, name: [], codeLine: textWidth(together, "semibold") });
    }
    for (const head of heads) {
      const kinds: Array<BoxContent["kind"]> = [null];
      // The pill beside the code, or on a line of its own; without the code only where it tells the box from its twin.
      if (kind && (head.codeLine !== null || twin)) {
        if (head.codeLine !== null && head.codeLine + pillWidth(kind) <= width)
          kinds.push({ label: kind, ownLine: false });
        if (pillWidth(kind) <= width) kinds.push({ label: kind, ownLine: true });
      }
      for (const pill of kinds) {
        const top = (head.code ? 1 : 0) + head.name.length + (pill?.ownLine ? 1 : 0);
        const left = lines - top;
        const base = {
          code: head.code,
          ...(head.code && usedShortCode ? { shortCode: usedShortCode } : {}),
          head: head.head,
          name: head.name,
          kind: pill,
          note: null,
          room: null,
          roomInline: null,
          used: top,
        };
        const kindRank = pill ? 1 : 0;
        const tail = (noteRank: number, roomRank: number, own: number) => [
          1,
          pieces,
          noteRank > 0 ? 1 : 0,
          ...(twin ? [kindRank] : []),
          roomRank > 0 ? 1 : 0,
          head.code ? 1 : 0,
          roomRank,
          rank,
          kindRank,
          own,
          pill?.ownLine ? 0 : 1,
          -top,
          shrunk ? 0 : 1,
        ];
        if (note.length) {
          const noteSet = noteLines(note, width, noteFace, left);
          if (noteSet) {
            const noted = { ...base, note: noteSet.lines, used: top + noteSet.lines.length };
            const after = roomAfterNote ? roomIn(lines - noted.used) : null;
            if (after)
              offer(tail(note.length - noteSet.rank + 1, after.rank, 1), {
                ...noted,
                room: after.lines,
                used: noted.used + after.lines.length,
              });
            offer(tail(note.length - noteSet.rank + 1, 0, 1), noted);
          } else offer(tail(0, 0, 1), base);
          continue;
        }
        const shown = roomIn(left);
        if (shown) offer(tail(0, shown.rank, 1), { ...base, room: shown.lines, used: top + shown.lines.length });
        // No line left for it: the room after the name's last line, where the whole line keeps the box's size (`UNSEEN`). On
        // the code's line that is code, name and a pill beside them: measured without them, "B999 BWL · Kupferbau, HS 25" needed
        // 74 % (review 17.11.).
        const last = head.head ?? head.name[head.name.length - 1];
        if (roomText && last) {
          const line =
            textWidth(head.head ? `${shownCode} ${head.head}` : last, "semibold") +
            (head.head && pill && !pill.ownLine ? pillWidth(pill.label) : 0);
          const inline = partRuns([last, roomText])[1] ?? "";
          if (line + textWidth(inline, "regular") <= width / UNSEEN)
            offer(tail(0, 1, 0), { ...base, roomInline: inline });
        }
        offer(tail(0, 0, 1), base);
      }
    }
  }
  if (best) return (best as { content: BoxContent }).content;
  // No form of the name fits whole: its first whole words in the lines the box has (an hour or more: at shorter pieces where
  // need be); where not even its first word fits, the code alone.
  const words = (cut: string[]) => ({
    code: false,
    head: null,
    name: cut,
    kind: null,
    note: null,
    room: null,
    roomInline: null,
    used: cut.length,
  });
  const cut = nameHead(name, width, "semibold", lines);
  const loose = cut.length || brief ? cut : nameHead(name, width, "semibold", lines, 1);
  if (loose.length) return words(loose);
  const last = code ?? lastCode;
  if (!last) return words([]);
  if (textWidth(last, "semibold") <= wide) return { ...words([]), code: true, used: 1 };
  // A prefix every module of the programme shares says nothing in the student's week: "QDS-EC1a", "QDS-EC1b" and "QDS-FO10"
  // fit no line of an iPhone SE's 45-minute box, which then named nothing (review 17.11.); "EC1a" does.
  return shortCode && shortCode !== last && textWidth(shortCode, "semibold") <= wide
    ? { ...words([]), code: true, shortCode, used: 1 }
    : words([]);
}

/**
 * How many lines the module's name needs at least at `width`, in its shortest form, set as a box of an hour or more sets it
 * (`boxContent`: pieces under four letters only where no other fit); `Infinity` where a word of it fits no line at all.
 */
export function nameLineCount(name: string, width: number): number {
  const count = (minPiece: number) =>
    Math.min(
      ...nameForms(name).map((form) => {
        const lines = boxLines(form, width / SHRINK, "semibold", true, minPiece);
        return linesFit(lines, width / SHRINK, "semibold") ? lines.length : Infinity;
      }),
    );
  const strict = count(MIN_PIECE);
  return Number.isFinite(strict) ? strict : count(1);
}

/**
 * The first note form that fits whole into `max` lines, no word broken (a struck room tore as "Hörsaal / 10", review o2), each
 * line within the width: a start kept whole with its date ("ab 13.01.", 52 pt) was set into a 34 pt strip.
 */
function noteLines(
  forms: readonly string[],
  width: number,
  face: Face,
  max: number,
): { lines: string[]; rank: number } | null {
  if (max <= 0) return null;
  for (let rank = 0; rank < forms.length; rank++) {
    for (const at of [width, width / SHRINK]) {
      const set = boxLines(forms[rank] ?? "", at, face);
      if (set.length <= max && !set.some((line) => line.endsWith("-")) && linesFit(set, at, face))
        return { lines: set, rank };
    }
  }
  return null;
}
