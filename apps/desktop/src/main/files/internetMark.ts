/**
 * The Mark-of-the-Web: the `Zone.Identifier` stream browsers write next to every download. Office opens a marked file in Protected
 * View (no macros, no remote templates, no external links reaching the network until the student allows it), SmartScreen checks a
 * marked program, and Explorer passes the mark on to what is unpacked from a marked zip. Files Node writes carry none, so every
 * file the app puts into the student's folder gets it here, before it shows there (`documents.ts`). Mail attachments will too.
 *
 * Only `ZoneId=3` (Internet): no `HostUrl` or `ReferrerUrl`, since ILIAS addresses name the course and can carry a session.
 * A volume that keeps no streams (FAT32, exFAT, some network shares) refuses the write: the file arrives without the mark, and
 * `isFromInternet` then answers false, so Office files there are shown in Explorer instead of opened (`shellOpen.ts`).
 */
import { readFile, writeFile } from "node:fs/promises";

const STREAM = ":Zone.Identifier";
const INTERNET = "[ZoneTransfer]\r\nZoneId=3\r\n";

/** True when the mark was written; false where the volume (or a system other than Windows) keeps none. Never throws. */
export async function markFromInternet(full: string): Promise<boolean> {
  // Elsewhere a colon is part of a name: this would make a second file, not a stream.
  if (process.platform !== "win32") return false;
  try {
    await writeFile(full + STREAM, INTERNET);
    return true;
  } catch {
    return false;
  }
}

/** True when the file carries a mark of the Internet zone or a stricter one (3 Internet, 4 Restricted). */
export async function isFromInternet(full: string): Promise<boolean> {
  if (process.platform !== "win32") return false;
  const text = await readFile(full + STREAM, "utf8").catch(() => "");
  const zone = /^ZoneId=(\d+)\s*$/m.exec(text);
  return zone !== null && Number(zone[1]) >= 3;
}
