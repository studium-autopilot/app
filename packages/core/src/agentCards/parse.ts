/**
 * Reads agent cards v1 as the server keeps them: the index, and a segment expanded into one entry per card with its text and
 * stats. A value of another version or shape says so with the path of the first problem, never half a result. Card ids and
 * texts come from the same `cardsOfNote` and `cardFace` the app uses, so they are the ids and sides the student sees.
 */
import { cardFace, cardsOfNote, type NoteKind } from "../learning/cards";
import { decodeCard } from "./stateTuple";
import {
  AGENT_CARDS_VERSION,
  type AgentCard,
  type AgentCardsDeck,
  type AgentCardsIndex,
  type AgentCardsLeftOut,
  type AgentCardsRead,
  type AgentCardsSegment,
  type AgentCardsSegmentInfo,
  type AgentCardText,
} from "./types";

type Path = (string | number)[];
type Fields = Record<string, unknown>;

const KINDS: readonly NoteKind[] = ["basic", "reversed", "cloze"];
const fail = (...path: Path): { ok: false; path: Path } => ({ ok: false, path });
const isObject = (value: unknown): value is Fields =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === "string";
const isCount = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

function readJson(json: string): unknown {
  try {
    return JSON.parse(json);
  } catch {
    return undefined;
  }
}

/** The fields an index's deck and left-out deck share; the key of the first bad field, or null. */
function badDeckField(deck: Fields, counts: readonly string[]): string | null {
  if (!isText(deck.id)) return "id";
  if (!isText(deck.title)) return "title";
  if (deck.module !== undefined && !isText(deck.module)) return "module";
  if (deck.paused !== undefined && deck.paused !== true) return "paused";
  return counts.find((key) => !isCount(deck[key])) ?? null;
}

const DECK_COUNTS = ["notes", "cards", "new", "lapsed", "leech", "suspended", "first", "segments"];

export function parseAgentCardsIndex(json: string): AgentCardsRead<AgentCardsIndex> {
  const value = readJson(json);
  if (!isObject(value)) return fail();
  if (value.v !== AGENT_CARDS_VERSION) return fail("v");
  const hour = value.dayStartHour;
  if (!isCount(hour) || hour > 23) return fail("dayStartHour");
  const { decks: rawDecks, segments: rawSegments, leftOut: rawLeftOut } = value;
  if (!Array.isArray(rawDecks)) return fail("decks");
  if (!Array.isArray(rawSegments)) return fail("segments");
  if (!Array.isArray(rawLeftOut)) return fail("leftOut");

  const segments: AgentCardsSegmentInfo[] = [];
  for (let i = 0; i < rawSegments.length; i++) {
    const s: unknown = rawSegments[i];
    if (!Array.isArray(s) || s.length !== 7 || !s.every(isCount) || (s[0] as number) >= rawDecks.length)
      return fail("segments", i);
    const [deck, notes, cards, fresh, lapsed, leech, due] = s as number[];
    segments.push({
      deck: deck!,
      notes: notes!,
      cards: cards!,
      new: fresh!,
      lapsed: lapsed!,
      leech: leech!,
      earliestDue: due || null,
    });
  }
  const decks: AgentCardsDeck[] = [];
  for (let i = 0; i < rawDecks.length; i++) {
    const d: unknown = rawDecks[i];
    if (!isObject(d)) return fail("decks", i);
    const bad = badDeckField(d, DECK_COUNTS);
    if (bad) return fail("decks", i, bad);
    const tooLarge = d.tooLarge ?? [];
    if (!Array.isArray(tooLarge) || !tooLarge.every(isText)) return fail("decks", i, "tooLarge");
    const first = d.first as number;
    const count = d.segments as number;
    if (first + count > segments.length || segments.slice(first, first + count).some((s) => s.deck !== i))
      return fail("decks", i, "segments");
    decks.push({
      id: d.id as string,
      title: d.title as string,
      module: (d.module as string | undefined) ?? null,
      paused: d.paused === true,
      notes: d.notes as number,
      cards: d.cards as number,
      new: d.new as number,
      lapsed: d.lapsed as number,
      leech: d.leech as number,
      suspended: d.suspended as number,
      first,
      segments: count,
      tooLarge,
    });
  }
  const leftOut: AgentCardsLeftOut[] = [];
  for (let i = 0; i < rawLeftOut.length; i++) {
    const d: unknown = rawLeftOut[i];
    if (!isObject(d)) return fail("leftOut", i);
    const bad = badDeckField(d, ["notes", "cards"]);
    if (bad) return fail("leftOut", i, bad);
    const { id, title, module, notes, cards } = d as {
      id: string;
      title: string;
      module?: string;
      notes: number;
      cards: number;
    };
    leftOut.push({ id, title, module: module ?? null, paused: d.paused === true, notes, cards });
  }
  return { ok: true, value: { v: AGENT_CARDS_VERSION, dayStartHour: hour, decks, segments, leftOut } };
}

function cardText(note: { kind: NoteKind; front: string; back: string }, ord: number): AgentCardText {
  const face = cardFace(note, ord);
  if (face.kind === "cloze") return { kind: "cloze", text: note.front, gap: ord, extra: note.back };
  if (note.kind === "basic") return { kind: "basic", front: face.prompt, back: face.answer };
  return ord === 1
    ? { kind: "reversed", front: face.prompt, back: face.answer, side: "reverse" }
    : { kind: "reversed", front: face.prompt, back: face.answer };
}

export function parseAgentCardsSegment(json: string): AgentCardsRead<AgentCardsSegment> {
  const value = readJson(json);
  if (!isObject(value)) return fail();
  if (value.v !== AGENT_CARDS_VERSION) return fail("v");
  const { deck, chapters, notes } = value;
  if (!isText(deck)) return fail("deck");
  if (!Array.isArray(chapters) || !chapters.every(isText)) return fail("chapters");
  if (!Array.isArray(notes)) return fail("notes");

  const cards: AgentCard[] = [];
  for (let i = 0; i < notes.length; i++) {
    const n: unknown = notes[i];
    if (!Array.isArray(n) || n.length < 5 || n.length > 7) return fail("notes", i);
    const [id, rank, kindCode, front, back, chapter = 0, states = []] = n as unknown[];
    const kind = typeof kindCode === "number" ? KINDS[kindCode] : undefined;
    if (!isText(id) || !isCount(rank) || !kind || !isText(front) || !isText(back)) return fail("notes", i);
    if (!isCount(chapter) || chapter > chapters.length) return fail("notes", i, 5);
    const note = { id, kind, front, back };
    const refs = cardsOfNote(note);
    if (!Array.isArray(states) || (n.length === 7 && states.length !== refs.length)) return fail("notes", i, 6);
    for (let c = 0; c < refs.length; c++) {
      const ref = refs[c]!;
      const decoded = decodeCard(states[c] ?? 0);
      if (!decoded.ok) return decoded.field === null ? fail("notes", i, 6, c) : fail("notes", i, 6, c, decoded.field);
      cards.push({
        id: ref.id,
        note: id,
        deck,
        chapter: chapter ? (chapters[chapter - 1] as string) : null,
        rank,
        text: cardText(note, ref.ord),
        stats: decoded.stats,
      });
    }
  }
  return { ok: true, value: { deck, cards } };
}
