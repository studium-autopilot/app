/**
 * The places sealed bytes are bound to: a space, a device slot on the server, a sync device id and a file name. They go into
 * associated data and HMAC input joined by `\n` and `/`, so neither may appear in them; and they are plain ASCII, so no
 * Unicode normalisation can make two devices compute different bytes for what looks like one name. The sync's names fit:
 * device ids `d` + base36, `state.json`, `learning-YYYY-MM.jsonl`.
 */
/** The longest id and file name the relay takes; a sealed name is padded to hold both (`names.ts`). */
export const MAX_ID_LENGTH = 64;
export const MAX_NAME_LENGTH = 128;
const ID = new RegExp(`^[A-Za-z0-9_-]{1,${MAX_ID_LENGTH}}$`);
const NAME = new RegExp(`^[A-Za-z0-9._-]{1,${MAX_NAME_LENGTH}}$`);

/** A space id or a device slot as the server gives them, or a sync device id. */
export const isRelayId = (value: string): boolean => ID.test(value);

/** A sync file's name. */
export const isFileName = (value: string): boolean => NAME.test(value);

/** Where a sync file belongs: its space, the device that writes it and its name in that device's folder. */
export interface FileRef {
  space: string;
  device: string;
  name: string;
}

export type FilePart = keyof FileRef;

/** The first part of `ref` that isn't well-formed, or null when all are. */
export function invalidFilePart(ref: FileRef): FilePart | null {
  if (!isRelayId(ref.space)) return "space";
  if (!isRelayId(ref.device)) return "device";
  return isFileName(ref.name) ? null : "name";
}
