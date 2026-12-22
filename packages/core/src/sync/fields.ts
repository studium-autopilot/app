/**
 * Rows merged field by field (docs/sync.md › Merge): for a value whose parts the student changes apart, the profile, where a first
 * start's guesses must give way to what another device holds while an edit of one field stands. The value is a JSON object whose
 * fields sit next to `~`, a map of each field's stamp `[t, device]`: a field stamped there without a value was cleared then, and
 * `~["*"]`, where there, is when every field not named was cleared. A row in the whole-row form (no `~`: an older app's write, an
 * older state file) means what it always meant: each of its fields written at its stamp, every other one cleared then. So the two
 * forms merge into one, field by field, the later stamp winning each: commutative, associative and idempotent, and a field only a
 * newer app writes passes through with its own stamp. One field goes one way only: a first start done (`onboarded: true`) stays
 * done whatever the stamps, so no version from before it, an older app's included, can send a device back to the first start.
 */
import type { SyncRow } from "./rows";

export const FIELD_STAMPS = "~";
/** In `~`: when every field the map doesn't name was cleared. */
const REST = "*";
/** Fields whose `true` wins over every other version of them, whatever the stamps. */
const ONE_WAY = ["onboarded"];

/** One field's version: `value` is its JSON text, absent where it was cleared. */
export interface FieldVersion {
  field: string;
  t: number;
  device: string;
  value?: string;
}

type Version = Omit<FieldVersion, "field">;

interface Fields {
  rest: Version | null;
  named: Map<string, Version>;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function stampOf(value: unknown): Version | null {
  if (!Array.isArray(value) || value.length !== 2) return null;
  const [t, device] = value as unknown[];
  return Number.isSafeInteger(t) && (t as number) >= 0 && typeof device === "string"
    ? { t: t as number, device }
    : null;
}

/** Whether a row's value is in the field form. Cheap for the rows of every other kind, which never hold `"~"`. */
function isFieldRow(row: SyncRow): boolean {
  if (!row.value.includes(`"${FIELD_STAMPS}"`)) return false;
  const value = parse(row.value);
  return isRecord(value) && isRecord(value[FIELD_STAMPS]);
}

/** Whether a row is an older bundle's unfinished first-start profile in whole-row form (`onboarded: false`, no `~`). */
function isUnfinishedWholeProfile(row: SyncRow, value: unknown = row.deleted ? undefined : parse(row.value)): boolean {
  return (
    !row.deleted &&
    row.kind === "profile" &&
    isRecord(value) &&
    !isRecord(value[FIELD_STAMPS]) &&
    value.onboarded === false
  );
}

function fieldsOf(row: SyncRow): Fields {
  const own: Version = { t: row.t, device: row.device };
  const value = row.deleted ? undefined : parse(row.value);
  const named = new Map<string, Version>();
  const stamps = isRecord(value) ? value[FIELD_STAMPS] : undefined;
  if (!isRecord(value) || !isRecord(stamps)) {
    // The whole-row form; a tombstone or a damaged value holds no field. An unfinished first-start profile from an older bundle
    // (`onboarded: false`, no `~`) takes a settled provisional stamp (`<= 1`) so syncing its older `state.json` cannot overwrite
    // local provisional first-start answers.
    const effective = isUnfinishedWholeProfile(row, value) ? { t: Math.min(row.t, 1), device: row.device } : own;
    if (isRecord(value)) {
      for (const [field, v] of Object.entries(value))
        if (field !== FIELD_STAMPS) named.set(field, { ...effective, value: JSON.stringify(v) });
    }
    return { rest: effective, named };
  }
  for (const [field, stamp] of Object.entries(stamps)) {
    const version = stampOf(stamp);
    if (field !== REST && version) named.set(field, version);
  }
  for (const [field, v] of Object.entries(value)) {
    if (field !== FIELD_STAMPS) named.set(field, { ...(stampOf(stamps[field]) ?? own), value: JSON.stringify(v) });
  }
  return { rest: stampOf(stamps[REST]), named };
}

/**
 * A total order of one field's versions: a one-way field's `true` above the rest, then the later stamp, the device id breaking a
 * tie. One device never stamps two writes with one time, so the last steps, a clearing over a value (as a tombstone wins over a
 * live row) and then the value, only order the versions of a damaged or edited file, the same way on every device.
 */
function compare(field: string, a: Version, b: Version): number {
  const [doneA, doneB] = [done(field, a), done(field, b)];
  if (doneA !== doneB) return doneA ? 1 : -1;
  if (a.t !== b.t) return a.t - b.t;
  if (a.device !== b.device) return a.device < b.device ? -1 : 1;
  if ((a.value === undefined) !== (b.value === undefined)) return a.value === undefined ? 1 : -1;
  if (a.value === b.value || a.value === undefined || b.value === undefined) return 0;
  return a.value < b.value ? -1 : 1;
}

const done = (field: string, version: Version): boolean => version.value === "true" && ONE_WAY.includes(field);

const later = (field: string, a: Version | null, b: Version | null): Version | null =>
  !a ? b : !b ? a : compare(field, a, b) >= 0 ? a : b;

/**
 * Whether two versions of a row merge field by field: never for two identical rows (keeping idempotence and the whole-row form
 * when nothing changed), always for two distinct profile rows (so whole-row profiles, unfinished older-bundle profiles, tombstones
 * and field-form profiles share one associative merge path), and for any other kind where either is in the field form or only one
 * says a one-way field is `true`.
 */
export function mergesByField(a: SyncRow, b: SyncRow): boolean {
  if (
    a === b ||
    (a.value === b.value &&
      a.t === b.t &&
      a.device === b.device &&
      a.deleted === b.deleted &&
      (a.origin ?? "student") === (b.origin ?? "student") &&
      (a.effectiveAt ?? a.t) === (b.effectiveAt ?? b.t))
  ) {
    return false;
  }
  return (
    a.kind === "profile" ||
    isFieldRow(a) ||
    isFieldRow(b) ||
    ONE_WAY.some((field) => saysDone(a, field) !== saysDone(b, field))
  );
}

function saysDone(row: SyncRow, field: string): boolean {
  if (row.deleted || !row.value.includes(`"${field}"`)) return false;
  const value = parse(row.value);
  return isRecord(value) && value[field] === true;
}

/**
 * A field's version in a row: its own, or the clearing of every unnamed field where that is later. One write stamps the fields it
 * sets and the clearing of the rest alike (the whole-row form): there its own field stands.
 */
function versionIn(fields: Fields, field: string): Version | null {
  const named = fields.named.get(field) ?? null;
  const rest = fields.rest && { t: fields.rest.t, device: fields.rest.device };
  if (named && rest && named.t === rest.t && named.device === rest.device) return named;
  return later(field, named, rest);
}

/** Every named field's version in a row, cleared ones too, and when every other field was cleared (null: never). */
export function fieldVersions(row: SyncRow): { rest: { t: number; device: string } | null; fields: FieldVersion[] } {
  const fields = fieldsOf(row);
  const versions = [...fields.named.keys()].sort().flatMap((field) => {
    const version = versionIn(fields, field);
    return version ? [{ field, ...version }] : [];
  });
  return { rest: fields.rest, fields: versions };
}

/** Two versions of one row as one, in the field form; its stamp is the later of theirs. */
export function mergeFieldRows(a: SyncRow, b: SyncRow): SyncRow {
  const [x, y] = [fieldsOf(a), fieldsOf(b)];
  const rest = later(REST, x.rest, y.rest);
  const value: Record<string, unknown> = {};
  const stamps: Record<string, [number, string]> = rest ? { [REST]: [rest.t, rest.device] } : {};
  for (const field of [...new Set([...x.named.keys(), ...y.named.keys()])].sort()) {
    const won = later(field, versionIn(x, field), versionIn(y, field));
    // A clearing that is the clearing of every unnamed field is said once, by `*`.
    if (!won || (won.value === undefined && rest && compare(field, won, rest) === 0)) continue;
    if (won.value !== undefined) value[field] = JSON.parse(won.value);
    stamps[field] = [won.t, won.device];
  }
  const stamp = later(REST, { t: a.t, device: a.device }, { t: b.t, device: b.device }) ?? a;
  return {
    kind: a.kind,
    key: a.key,
    value: JSON.stringify({ ...value, [FIELD_STAMPS]: stamps }),
    t: stamp.t,
    device: stamp.device,
    deleted: false,
  };
}

/**
 * A write of some fields at `stamp` (a value of `undefined` clears that field), merged into the row held (null: none yet). A
 * field another version wrote later stays as it is: a provisional stamp never replaces a real one. `edit`: the student's edit,
 * which ends with its fields: one whose held version is stamped as late or later (a device whose clock runs ahead wrote it) is
 * stamped just after that, so it wins on every device, while the row keeps `stamp` (the device's clock doesn't move for it).
 * `together`: groups of fields that are one choice (a profile's programme, parts and track); a group's fields in this write take
 * the latest stamp any of them got, so a merge keeps all of them or none, also where their held versions differ.
 */
export function writeFields(
  held: SyncRow | null,
  kind: string,
  key: string,
  fields: Readonly<Record<string, unknown>>,
  stamp: { t: number; device: string },
  edit = false,
  together: readonly (readonly string[])[] = [],
): SyncRow {
  const before = held && edit ? fieldsOf(held) : null;
  const value: Record<string, unknown> = {};
  const stamps: Record<string, [number, string]> = {};
  for (const field of Object.keys(fields).sort()) {
    if (field === FIELD_STAMPS) continue;
    if (fields[field] !== undefined) value[field] = fields[field];
    const version = before && versionIn(before, field);
    stamps[field] = [version && version.t >= stamp.t ? version.t + 1 : stamp.t, stamp.device];
  }
  for (const group of together) {
    const t = Math.max(...group.map((field) => stamps[field]?.[0] ?? stamp.t));
    for (const field of group) if (stamps[field]) stamps[field] = [t, stamp.device];
  }
  const write: SyncRow = {
    kind,
    key,
    value: JSON.stringify({ ...value, [FIELD_STAMPS]: stamps }),
    t: stamp.t,
    device: stamp.device,
    deleted: false,
  };
  return mergeFieldRows(held ?? write, write);
}
