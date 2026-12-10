/**
 * The learning event log, the source of truth for every card's state. Each device appends only its own events (id
 * `device:seq.tag`, `eventId`); devices exchange them and every device orders all events the same way, by time `t`, then device,
 * then seq, then id. Undo is a tombstone event that names its target; events are never deleted. Every other event concerns
 * exactly one card.
 */
import * as v from "valibot";
import { isRating, type Rating } from "./fsrs";
import type { CardAction } from "./scheduler";

export type EventId = string;
export type CardId = string;

export interface EventHeader {
  id: EventId;
  device: string;
  seq: number;
  /** Milliseconds since the epoch from the device's hybrid logical clock (see `clock.ts`). */
  t: number;
}

export type CardEventBody = { kind: "rate"; cardId: CardId; rating: Rating; durationMs: number } | { kind: CardAction; cardId: CardId };

export type EventBody = CardEventBody | { kind: "undo"; target: EventId };

export type LearningEvent = EventHeader & EventBody;

/** An event that changes one card (everything but `undo`). */
export type CardEvent = EventHeader & CardEventBody;

export type EventKind = EventBody["kind"];

export const CARD_ACTIONS: readonly CardAction[] = ["suspend", "unsuspend", "reset", "bury"];

/** Answer times above a minute count as a minute, as in Anki. */
export const MAX_ANSWER_MS = 60_000;

/** Characters of an event's tag (`eventTag`). */
const TAG_LENGTH = 8;
const TAG = /^[0-9a-z]{8}$/;

/**
 * An event's id: its device and sequence number, and the tag the device drew for it (`eventTag`). The tag comes from the random
 * source, not from the log, so two devices with one id (a database that moved with the app's container to another iPhone, which
 * numbers on from the same `seq`) never give two events one id. An id without a tag (an Obsidian import's) is valid too.
 */
export function eventId(device: string, seq: number, tag?: string): EventId {
  return tag === undefined ? `${device}:${seq}` : `${device}:${seq}.${tag}`;
}

/** A new event's tag: `TAG_LENGTH` base-36 characters from `random` (crypto-backed on the device). */
export function eventTag(random: () => number): string {
  let tag = "";
  for (let i = 0; i < TAG_LENGTH; i++) tag += Math.floor(random() * 36).toString(36);
  return tag;
}

/** Whether `id` is the id of `device`'s event `seq`, with or without a tag. */
function isIdOf(id: string, device: string, seq: number): boolean {
  const base = eventId(device, seq);
  return id === base || (id.startsWith(`${base}.`) && TAG.test(id.slice(base.length + 1)));
}

/** Total order shared by all devices; the id decides between two devices' events with one device id, seq and time. */
export function compareEvents(a: EventHeader, b: EventHeader): number {
  if (a.t !== b.t) return a.t - b.t;
  if (a.device !== b.device) return a.device < b.device ? -1 : 1;
  if (a.seq !== b.seq) return a.seq - b.seq;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Sorted copy without duplicate ids (the same event can arrive from several sync files). */
export function sortEvents<E extends EventHeader>(events: readonly E[]): E[] {
  const byId = new Map<EventId, E>();
  for (const event of events) if (!byId.has(event.id)) byId.set(event.id, event);
  return [...byId.values()].sort(compareEvents);
}

/**
 * The latest time an event or a synced row may carry: 9999-12-30 23:59:59.999 UTC, still in 9999 in Berlin, so its month has a
 * file name (`learning-YYYY-MM.jsonl`). A later one from another device's file is refused: its month would have none, and sync
 * would stop at it on every device.
 */
export const MAX_EVENT_TIME = 253_402_214_399_999;

const DEVICE = v.pipe(v.string(), v.regex(/^[A-Za-z0-9_-]{1,64}$/));
const CARD = v.pipe(v.string(), v.minLength(1), v.maxLength(120));
const HEADER = {
  id: v.string(),
  device: DEVICE,
  seq: v.pipe(v.number(), v.safeInteger(), v.minValue(0)),
  t: v.pipe(v.number(), v.safeInteger(), v.minValue(0), v.maxValue(MAX_EVENT_TIME)),
};
const SCHEMA = v.variant("kind", [
  v.object({ ...HEADER, kind: v.literal("rate"), cardId: CARD, rating: v.custom<Rating>(isRating), durationMs: v.optional(v.number(), 0) }),
  v.object({ ...HEADER, kind: v.picklist(CARD_ACTIONS), cardId: CARD }),
  v.object({ ...HEADER, kind: v.literal("undo"), target: v.pipe(v.string(), v.minLength(3), v.maxLength(96)) }),
]);

export type DecodedEvent = { ok: true; event: LearningEvent } | { ok: false; reason: "shape" | "id" };

/** One event from another device's file (untrusted JSON) → a checked event; durations are clamped. */
export function decodeEvent(value: unknown): DecodedEvent {
  const parsed = v.safeParse(SCHEMA, value);
  if (!parsed.success) return { ok: false, reason: "shape" };
  const raw = parsed.output;
  if (!isIdOf(raw.id, raw.device, raw.seq)) return { ok: false, reason: "id" };
  const header = { id: raw.id, device: raw.device, seq: raw.seq, t: raw.t };
  if (raw.kind === "rate") {
    const durationMs = Number.isFinite(raw.durationMs) ? Math.min(Math.max(0, Math.round(raw.durationMs)), MAX_ANSWER_MS) : 0;
    return { ok: true, event: { ...header, kind: "rate", cardId: raw.cardId, rating: raw.rating, durationMs } };
  }
  if (raw.kind === "undo") return { ok: true, event: { ...header, kind: "undo", target: raw.target } };
  return { ok: true, event: { ...header, kind: raw.kind, cardId: raw.cardId } };
}
