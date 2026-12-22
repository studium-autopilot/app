/**
 * The profile's one row (kind and key `profile`) in the field form (core `sync/fields.ts`, docs/sync.md › Merge): every field with
 * its own stamp, so a write changes only the fields it names, an edit after a first start stamps only what it changed, and each of
 * the first start's answers stays provisional on its own. The fields sit where they always did: an older bundle reads them as
 * before and ignores the stamps, and a row it writes in the whole-row form merges as what it meant.
 */
import { fieldVersions, writeFields, type StudyProfile, type SyncRow, type TrackChoice } from "@studium-autopilot/core";
import type { Db } from "./db";
import { PROVISIONAL_BELOW, type Stamp } from "./stamp";
import type { SyncedTx } from "./syncedTx";
import { isRecord, putSyncedRows, syncRow } from "./userRows";

const KIND = "profile";
const KEY = "profile";
/** One choice (`services/studyActions.ts` writes them together): a merge keeps all three of one write or none. */
const DEGREE_CHOICE = ["programme", "parts", "track"] as const;

export const EMPTY_PROFILE: StudyProfile = { studyStart: null, track: "open", leaveSemesters: [] };

/** Fields of the profile to write; `undefined` clears an optional one. */
export type ProfilePatch = Partial<StudyProfile> & { onboarded?: boolean };

export const profileRow = (db: Db): Promise<SyncRow | null> => syncRow(db, KIND, KEY);

const optional = <K extends string, V>(key: K, value: V | null): Partial<Record<K, V>> =>
  (value === null ? {} : { [key]: value }) as Partial<Record<K, V>>;

/** A field's validated stamp time in a stored value's `~` via `fieldVersions`, null where it has none (the whole-row form or invalid stamp). */
function stampTime(stored: Record<string, unknown>, field: string): number | null {
  if (!isRecord(stored["~"])) return null;
  const { fields } = fieldVersions({
    kind: KIND,
    key: KEY,
    value: JSON.stringify(stored),
    t: -1,
    device: "",
    deleted: false,
  });
  const version = fields.find((one) => one.field === field);
  return version && version.t >= 0 ? version.t : null;
}

/**
 * Whether the parts are a first start's beside a programme the student's edit wrote without them: an older app's edit, merged
 * with a new device's answers given before its first sync. This app writes programme and parts together, so that edit chose the
 * degree without parts, and as every edit it wins over the provisional answers (docs/sync.md › Merge). Parts the student chose in
 * Einstellungen carry a real stamp and stay, also beside an older app's later programme.
 */
function partsGaveWay(stored: Record<string, unknown>): boolean {
  const [parts, programme] = [stampTime(stored, "parts"), stampTime(stored, "programme")];
  return parts !== null && programme !== null && parts < PROVISIONAL_BELOW && programme >= PROVISIONAL_BELOW;
}

/** The profile a stored value holds (the default where there is none, a damaged field left out), and whether the first start is done. */
export function decodeProfile(stored: Record<string, unknown> | undefined): {
  profile: StudyProfile;
  onboarded: boolean;
} {
  if (!stored) return { profile: EMPTY_PROFILE, onboarded: false };
  return {
    profile: {
      studyStart: typeof stored.studyStart === "string" ? stored.studyStart : null,
      track: (typeof stored.track === "string" ? stored.track : "open") as TrackChoice,
      leaveSemesters: Array.isArray(stored.leaveSemesters) ? (stored.leaveSemesters as string[]) : [],
      ...optional("targetGrade", typeof stored.targetGrade === "number" ? stored.targetGrade : null),
      ...optional("programme", typeof stored.programme === "string" ? stored.programme : null),
      ...optional(
        "parts",
        Array.isArray(stored.parts) && stored.parts.every((id) => typeof id === "string") && !partsGaveWay(stored)
          ? (stored.parts as string[])
          : null,
      ),
      ...optional(
        "firstName",
        typeof stored.firstName === "string" && stored.firstName.trim() ? stored.firstName.trim() : null,
      ),
    },
    onboarded: stored.onboarded === true,
  };
}

/** The profile a row holds. */
export function profileOf(row: SyncRow | null): { profile: StudyProfile; onboarded: boolean } {
  if (!row || row.deleted) return decodeProfile(undefined);
  let value: unknown;
  try {
    value = JSON.parse(row.value);
  } catch {
    value = undefined;
  }
  return decodeProfile(isRecord(value) ? value : undefined);
}

/**
 * Writes the fields of `patch` at `stamp`, merged into the stored row field by field. In the caller's transaction. A real stamp is
 * the student's edit and wins over each field held (core `writeFields`); a provisional one gives way to every real field.
 * Programme, parts and track are one choice and take one stamp (`DEGREE_CHOICE`).
 */
export async function writeProfileFields(db: SyncedTx, patch: ProfilePatch, stamp: Stamp): Promise<void> {
  const edit = stamp.at >= PROVISIONAL_BELOW;
  await putSyncedRows(db, [
    writeFields(await profileRow(db), KIND, KEY, patch, { t: stamp.at, device: stamp.by }, edit, [DEGREE_CHOICE]),
  ]);
}

/** Every field of the profile at `at`, an absent optional one cleared: the demo's student. */
export async function saveProfile(db: SyncedTx, profile: StudyProfile, onboarded: boolean, at: Stamp): Promise<void> {
  const { programme, parts, targetGrade, firstName, ...required } = profile;
  await writeProfileFields(db, { ...required, programme, parts, targetGrade, firstName, onboarded }, at);
}

/**
 * A first start begun on an older bundle (before sync, or one that over-the-air updates rolled back to) wrote the whole profile at
 * a real stamp with `onboarded` false, and every answer the first start gives now is provisional: each would lose to it. At each
 * launch such a row of this device takes a provisional stamp (1, as V9's acknowledgments: below every first start's), so the
 * answers given since replace it on every device. Only the whole-row form: this app writes the profile in the field form.
 */
export async function settleOlderFirstStart(db: Db, device: string): Promise<void> {
  await db.run(
    `UPDATE user_row SET updated_at = 1, effective_at = NULL
     WHERE kind = ? AND key = ? AND deleted = 0 AND updated_by = ? AND updated_at <> 1 AND json_valid(value)
       AND json_type(value, '$."~"') IS NULL AND COALESCE(json_type(value, '$.onboarded'), '') <> 'true'`,
    [KIND, KEY, device],
  );
}

/**
 * This device's highest stamp below the real ones in the row, 0 without one: its next provisional write comes after it. A row an
 * older bundle's first start wrote, settled at 1 (`settleOlderFirstStart`), isn't one: the answers given now start at
 * `provisionalBase`, as any first start's, or they would lose to every later first start on another device.
 */
export function provisionalHeld(row: SyncRow | null, device: string): number {
  if (!row) return 0;
  const { rest, fields } = fieldVersions(row);
  const own = [row, ...(rest ? [rest] : []), ...fields].filter(
    (version) => version.device === device && version.t > 1 && version.t < PROVISIONAL_BELOW,
  );
  return Math.max(0, ...own.map((version) => version.t));
}
