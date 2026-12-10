/**
 * Test support, imported only by tests: what the backends hold, as the matrix checks it. iCloud's files as `memoryCloud` keeps
 * them; the relay's opened through a member's own backend (list and read, as its sync does) and its bytes and files as the
 * server books them. And where each learning event is: the design's "one copy per event per backend", each event once, in its
 * own device's month file.
 */
import { decodeEventFile, eventFileName, eventMonth, type LearningEvent } from "@studium-autopilot/core";
import type { Device, Fleet } from "./fleet";

export interface BackendFile {
  device: string;
  name: string;
  text: string;
}

export const icloudFiles = (f: Fleet): BackendFile[] =>
  [...f.icloud.files].map(([path, file]) => {
    const [device = "", name = ""] = path.split("/");
    return { device, name, text: file.text };
  });

/** Every file in the space, opened by `reader` (a member). */
export async function relayFiles(reader: Device): Promise<BackendFile[]> {
  const backend = reader.rt.deps.relay;
  if (!backend) throw new Error(`${reader.name} has no relay`);
  const listed = await backend.list(null);
  if (listed.kind !== "listing") throw new Error(`${reader.name} lists nothing: ${listed.kind}`);
  const files: BackendFile[] = [];
  for (const file of listed.files) {
    const read = await backend.read(file, 20_000);
    if (read.kind !== "ok") throw new Error(`${reader.name} can't read ${file.device}/${file.name}: ${read.kind}`);
    files.push({ device: file.device, name: file.name, text: read.text });
  }
  return files;
}

/** The sealed bytes and files the relay books for the space (every space of the fake: a test has one). */
export async function relayUsage(f: Fleet): Promise<{ bytes: number; files: number }> {
  const [row] = await f.world.fake.rows<{ bytes: number | null; files: number }>("SELECT SUM(size) AS bytes, COUNT(*) AS files FROM relay_file WHERE version IS NOT NULL");
  return { bytes: row?.bytes ?? 0, files: row?.files ?? 0 };
}

export interface Copies {
  /** Events in no file of the backend. */
  missing: string[];
  /** Events in more than one file (an own file and a copy count as two). */
  doubled: string[];
  /** Events in a file other than their own device's month file or its copy. */
  misplaced: string[];
  /** Month files' events, all together (for the bytes against the one-copy sum). */
  copies: number;
}

/**
 * Where each of `events` is among `files`: each should be once, in its device's folder and month, its own file
 * (`learning-<its month>.jsonl`) or a carrier's copy (`carried-<its month>.jsonl`), the two together.
 */
export function copiesOf(files: readonly BackendFile[], events: readonly Pick<LearningEvent, "id" | "device" | "t">[]): Copies {
  const places = new Map<string, string[]>();
  let copies = 0;
  for (const file of files) {
    if (!file.name.startsWith("learning-") && !file.name.startsWith("carried-")) continue;
    const decoded = decodeEventFile(file.text);
    if (decoded.kind !== "ok") continue;
    for (const event of decoded.events) {
      copies++;
      places.set(event.id, [...(places.get(event.id) ?? []), `${file.device}/${file.name.replace(/^carried-/, "learning-")}`]);
    }
  }
  const missing: string[] = [];
  const doubled: string[] = [];
  const misplaced: string[] = [];
  for (const event of events) {
    const at = places.get(event.id) ?? [];
    if (at.length === 0) missing.push(event.id);
    else if (at.length > 1) doubled.push(event.id);
    else if (at[0] !== `${event.device}/${eventFileName(eventMonth(event.t))}`) misplaced.push(event.id);
  }
  return { missing, doubled, misplaced, copies };
}

/** A short account of `copies` for an assertion's message. */
export const counted = (copies: Copies): { missing: number; doubled: number; misplaced: number } => ({
  missing: copies.missing.length,
  doubled: copies.doubled.length,
  misplaced: copies.misplaced.length,
});
