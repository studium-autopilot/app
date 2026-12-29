/**
 * Rows of things with parts a student changes apart (a to-do's text and its tick, a module's grade and its planned semester),
 * merged field by field: an edit of one part on the phone and of another on the PC both stay.
 *
 * A row says two things, and each merges on its own: whether the thing is there (the row's own version, a deletion a tombstone:
 * `compareRows`), and each field's version. A field's stamp sits in the value under `~f`, `[time, device]`; `*` there is when every
 * field not named was cleared. A row without `~f` was written whole: each field it has counts from the row, every other one was
 * cleared then. A whole tombstone (an app before this form deleted it) says nothing of when its fields were written, so they give
 * way to any other version. Both parts are maxima of total orders, so the merge is commutative, associative and idempotent.
 *
 * Not the profile's form (`fields.ts`, `~`): apps up to 1.0.8 merge a tombstone in that form back into a live row without fields.
 * They don't know `~f`, so they keep such a row as it is, whole, and the later version wins there. Of two versions written at the
 * same time by the same device they take the larger text, and a merged row has its winner's time and device: so such a value starts
 * with `|`, a number that grows with every field merged into it (`rankOf`), and they too end with the row that has them all;
 * `|` comes after every letter, so it also wins over that winner's own row, which has only its own fields.
 */
import { compareRows, effectiveAt, type SyncRow } from "./rowOrder";

export const RECORD_STAMPS = "~f";
const REST = "*";
/** The first key of the text, so it is the first thing two texts differ in; larger than any field's name (not `~`: `fields.ts`). */
export const RECORD_RANK = "|";
/** More fields than any kind has; each counts with its stamp, one that isn't named with the rest's. */
const RANKED_FIELDS = 64;
const RANK_DIGITS = 16;
/** Of a device's id (random base-36 text), what its number is made of: enough to tell a student's devices apart. */
const RANKED_CHARS = 6;
const DEVICE_DIGITS = 10;

/**
 * The kinds merged so, each with its groups: fields that are one choice (a grade belongs to its status, a start to its end), so a
 * merge keeps all of one write's or none. A card's texts are one: an assistant's new question over the student's own answer to the old
 * one would be a card nobody wrote.
 */
const GROUPS: Readonly<Record<string, readonly (readonly string[])[]>> = {
  module: [["status", "grade"]],
  keySkillCourse: [["passed", "grade"]],
  eventState: [],
  ownEvent: [["start", "end", "startMinute", "endMinute"]],
  todo: [],
  board: [],
  deck: [],
  note: [
    ["kind", "front", "back"],
    ["deckId", "position"],
  ],
};

/**
 * The things both devices can begin (an event, a module of the catalogue: their keys aren't random), with what they are before the
 * student changes anything. A first write fills these in without the student having chosen them, so they give way to any choice.
 */
const UNTOUCHED: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  eventState: { done: false, hidden: false },
  module: { status: "open" },
};

/** Whether rows of this kind merge field by field. */
export const isRecordKind = (kind: string): boolean => Object.hasOwn(GROUPS, kind);

/** One field's version; `value` is its JSON text, absent where it was cleared. */
interface Version {
  t: number;
  device: string;
  value?: string;
}

interface Fields {
  rest: Version;
  named: Map<string, Version>;
}

const NEVER: Version = { t: 0, device: "" };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function parse(text: string): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(text);
    return isRecord(value) ? value : {};
  } catch {
    return {};
  }
}

function stampOf(value: unknown): Version | null {
  if (!Array.isArray(value) || value.length !== 2) return null;
  const [t, device] = value as unknown[];
  return Number.isSafeInteger(t) && (t as number) >= 0 && typeof device === "string"
    ? { t: t as number, device }
    : null;
}

/** A total order of a field's versions: the later stamp, the device breaking a tie; the rest orders damaged files alike everywhere. */
function compare(a: Version, b: Version): number {
  if (a.t !== b.t) return a.t - b.t;
  if (a.device !== b.device) return a.device < b.device ? -1 : 1;
  if (a.value === b.value) return 0;
  // A value over a clearing: the write that set a field cleared the ones it didn't name with the same stamp.
  if (a.value === undefined || b.value === undefined) return a.value === undefined ? -1 : 1;
  return a.value < b.value ? -1 : 1;
}

const later = (a: Version, b: Version): Version => (compare(a, b) >= 0 ? a : b);

function fieldsOf(row: SyncRow): Fields {
  const value = parse(row.value);
  const stamps = value[RECORD_STAMPS];
  const whole: Version = row.deleted ? NEVER : { t: effectiveAt(row), device: row.device };
  const named = new Map<string, Version>();
  const known = isRecord(stamps) ? stamps : null;
  if (known)
    for (const [field, stamp] of Object.entries(known)) {
      const version = stampOf(stamp);
      if (field !== REST && version) named.set(field, version);
    }
  for (const [field, one] of Object.entries(value)) {
    if (field === RECORD_STAMPS || field === RECORD_RANK) continue;
    const stamp = known ? (stampOf(known[field]) ?? whole) : whole;
    named.set(field, { t: stamp.t, device: stamp.device, value: JSON.stringify(one) });
  }
  return { rest: known ? (stampOf(known[REST]) ?? NEVER) : { ...whole }, named };
}

const versionIn = (fields: Fields, field: string): Version =>
  later(fields.named.get(field) ?? fields.rest, fields.rest);

function join(a: Fields, b: Fields): Fields {
  const named = new Map<string, Version>();
  for (const field of new Set([...a.named.keys(), ...b.named.keys()]))
    named.set(field, later(versionIn(a, field), versionIn(b, field)));
  return { rest: later(a.rest, b.rest), named };
}

/** A device's id as a number in the order `compare` breaks a tie by. */
function deviceNumber(device: string): number {
  let number = 0;
  for (let i = 0; i < RANKED_CHARS; i++) number = number * 128 + Math.min(127, device.charCodeAt(i) || 0);
  return number;
}

/**
 * Larger for the fields that hold more, never smaller after a merge: the sum of the fields' times, then of their devices' numbers.
 * A merge only moves a field forward, so where the times add up to the same, a field that moved did so by its device.
 */
function rankOf(fields: Fields): string {
  const others = Math.max(0, RANKED_FIELDS - fields.named.size);
  let times = others * fields.rest.t;
  let devices = others * deviceNumber(fields.rest.device);
  for (const field of fields.named.keys()) {
    const { t, device } = versionIn(fields, field);
    times += t;
    devices += deviceNumber(device);
  }
  return String(times).padStart(RANK_DIGITS, "0") + devices.toString(36).padStart(DEVICE_DIGITS, "0");
}

/** The fields as the value of a row whose version is `row`'s: one text for one state, the short whole form where it says it all. */
function valueOf(fields: Fields, row: SyncRow): string {
  const whole: Version = row.deleted ? NEVER : { t: effectiveAt(row), device: row.device };
  const same = (a: Version, b: Version) => a.t === b.t && a.device === b.device;
  const value: Record<string, unknown> = {};
  const stamps: Record<string, [number, string]> = { [REST]: [fields.rest.t, fields.rest.device] };
  let short = same(fields.rest, whole);
  for (const field of [...fields.named.keys()].sort()) {
    const version = versionIn(fields, field);
    if (version.value === undefined && same(version, fields.rest)) continue;
    if (version.value !== undefined) value[field] = JSON.parse(version.value);
    stamps[field] = [version.t, version.device];
    short &&= version.value !== undefined && same(version, whole);
  }
  return JSON.stringify(short ? value : { [RECORD_RANK]: rankOf(fields), ...value, [RECORD_STAMPS]: stamps });
}

function rowWith(version: SyncRow, fields: Fields): SyncRow {
  return { ...version, value: valueOf(fields, version) };
}

/**
 * Two versions of one row as one: there or deleted as the winner says, each field in its latest version. The winner is found without
 * the values: a merge writes its own text, so weighing texts would name another writer when three meet in another order.
 */
export function mergeRecords(a: SyncRow, b: SyncRow): SyncRow {
  const first = compareRows({ ...a, value: "" }, { ...b, value: "" }) >= 0;
  return rowWith(first ? a : b, join(fieldsOf(a), fieldsOf(b)));
}

/** A write of a row: its stamp, and what it says beyond the student's own act now. */
export interface RecordWrite {
  t: number;
  device: string;
  /** When it counts from; absent: `t`. An assistant's change counts from when it was sent. */
  from?: number;
  /** Who wrote it (`SyncRow.origin`); absent: the student. */
  origin?: string;
  /** Stored only where it is later than what it would replace; the student's act always is (`rowVersion`). */
  weighed?: boolean;
  /**
   * It changes parts of the thing without saying that the thing is there, so a deletion made elsewhere meanwhile stands. For things
   * that lose what belongs to them when they go: a page's deletion takes its entries, and a colour would bring it back empty.
   */
  parts?: boolean;
}

const countsFrom = (at: RecordWrite): number => at.from ?? at.t;

/** The version of a write over `held`: from just after what it replaces, where a device whose clock runs ahead wrote that. */
function rowVersion(held: SyncRow | null, kind: string, key: string, at: RecordWrite): SyncRow {
  const from = held ? Math.max(countsFrom(at), effectiveAt(held) + 1) : countsFrom(at);
  return {
    kind,
    key,
    value: "{}",
    t: at.t,
    device: at.device,
    deleted: false,
    ...(at.origin !== undefined && at.origin !== "student" ? { origin: at.origin } : {}),
    ...(from !== at.t ? { effectiveAt: from } : {}),
  };
}

/**
 * The edit that leaves the thing with `value`: only the fields that differ from the version held take this write's stamp
 * (with the rest of their group), so what another device changed meanwhile stays. Null when nothing differs, or
 * where a `weighed` write gives way to a later version of one of them. A thing that was deleted, or is new, is written whole; of one another device can begin too (`UNTOUCHED`) only what the student chose is stamped.
 */
export function editRecord(
  held: SyncRow | null,
  kind: string,
  key: string,
  value: Readonly<Record<string, unknown>>,
  at: RecordWrite,
): SyncRow | null {
  const next = new Map(
    Object.entries(value).flatMap(([field, one]) =>
      one === undefined || field === RECORD_STAMPS || field === RECORD_RANK
        ? []
        : [[field, JSON.stringify(one)] as const],
    ),
  );
  const before: Fields = held ? fieldsOf(held) : { rest: NEVER, named: new Map() };
  const all = new Set([...before.named.keys(), ...next.keys()]);
  const changed = new Set(
    [...all].filter((field) => !held || held.deleted || versionIn(before, field).value !== next.get(field)),
  );
  if (held && !held.deleted && changed.size === 0) return null;
  for (const group of GROUPS[kind] ?? [])
    if (group.some((field) => changed.has(field))) for (const field of group) changed.add(field);
  if (at.weighed && held) {
    // Against the fields it changes, as a merge would: a later edit of another field doesn't stand in its way, a deletion does.
    const there = held.deleted ? effectiveAt(held) : 0;
    const newest = Math.max(there, ...[...changed].map((field) => versionIn(before, field).t));
    if (newest > countsFrom(at)) return null;
  }
  // Taken beside what was written after it: the row stays that later write's, by its writer and time, or this one would count as
  // newer than it is, over a deletion made meanwhile too.
  const stays =
    held && !held.deleted && (at.parts === true || (at.weighed === true && effectiveAt(held) > countsFrom(at)));
  const row = stays ? held : rowVersion(held, kind, key, at);
  if (!held) {
    const whole: Version = { t: countsFrom(at), device: at.device };
    const untouched = UNTOUCHED[kind];
    const filled = (field: string) =>
      untouched !== undefined &&
      Object.hasOwn(untouched, field) &&
      next.get(field) === JSON.stringify(untouched[field]);
    const chosen = new Set([...next.keys()].filter((field) => !filled(field)));
    for (const group of GROUPS[kind] ?? [])
      if (group.some((field) => chosen.has(field))) for (const field of group) chosen.add(field);
    const named = new Map<string, Version>(
      [...next].map(([field, text]) => [field, { ...(chosen.has(field) ? whole : NEVER), value: text }]),
    );
    for (const field of untouched ? chosen : []) if (!named.has(field)) named.set(field, whole);
    return rowWith(row, { rest: untouched ? NEVER : whole, named });
  }
  // One time for the whole write, after every version it replaces.
  const t = Math.max(countsFrom(at), ...[...changed].map((field) => versionIn(before, field).t + 1));
  const named = new Map([...before.named.keys()].map((field) => [field, versionIn(before, field)]));
  for (const field of changed) {
    const text = next.get(field);
    named.set(field, { t, device: at.device, ...(text !== undefined ? { value: text } : {}) });
  }
  return rowWith(row, { rest: before.rest, named });
}

/**
 * A deletion: a tombstone that keeps the fields with their stamps, so "Rückgängig" on any device brings back the latest. Null where a
 * `weighed` one gives way to a version that counts from later.
 */
export function deleteRecord(held: SyncRow, at: RecordWrite): SyncRow | null {
  if (at.weighed && effectiveAt(held) > countsFrom(at)) return null;
  return rowWith({ ...rowVersion(held, held.kind, held.key, at), deleted: true }, fieldsOf(held));
}
