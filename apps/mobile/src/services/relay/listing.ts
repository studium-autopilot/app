/**
 * The relay's listing (`GET /v1/sync/files`, docs/relay.md › Routes) as the sync's: each file's sealed name opened and its pathId
 * computed again from it, so the server can't show one file under another's name; a name that doesn't open, or opens to another
 * pathId, is skipped like a file name this app doesn't know (docs/sync.md › Files). The server reads the files and `list_seq` in
 * one batch, so the listing shows every file as of that number: it is complete, and the number is the one a 304 answers to. It
 * also says how many devices the space has and whether it is of class `open`, which Einstellungen shows (and from which a lone
 * space's end is told, `relayText.ts`: 24 hours for `open`, 7 days for the rest).
 */
import { openName, type RelayPlatform, type SpaceKeys } from "@studium-autopilot/relay";
import type { SyncFile, SyncListing } from "../sync/backend";

type Listed = { id: string; name: string; version: number };

const isListed = (value: unknown): value is Listed => {
  const file = value as Partial<Listed> | null;
  return (
    typeof file === "object" &&
    file !== null &&
    typeof file.id === "string" &&
    typeof file.name === "string" &&
    Number.isSafeInteger(file.version)
  );
};

/** The listing in `body`; null when it isn't one the relay gives. */
export async function listingOf(
  platform: RelayPlatform,
  keys: SpaceKeys,
  space: string,
  body: Uint8Array,
): Promise<SyncListing | null> {
  let value: { list_seq?: unknown; files?: unknown; devices?: unknown; open?: unknown };
  try {
    value = JSON.parse(new TextDecoder().decode(body)) as typeof value;
  } catch {
    return null;
  }
  const seq = value?.list_seq;
  if (!Number.isSafeInteger(seq) || (seq as number) < 0 || !Array.isArray(value.files) || !value.files.every(isListed))
    return null;
  const devices = Array.isArray(value.devices) ? value.devices.length : undefined;
  const opened = await Promise.all(
    (value.files as Listed[]).map(async (file): Promise<SyncFile | null> => {
      const name = await openName(platform, keys, space, file.id, file.name);
      return name.kind === "ok" ? { device: name.device, name: name.name, version: String(file.version) } : null;
    }),
  );
  return {
    files: opened.filter((file): file is SyncFile => file !== null),
    complete: true,
    seq: seq as number,
    ...(devices !== undefined ? { devices, open: value.open === true } : {}),
  };
}
