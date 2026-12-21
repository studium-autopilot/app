/**
 * What the body of a read is (docs/sync.md › Files): the file; bytes that will never open (`unreadable`: read at their version,
 * so their device writes the file again and nobody fetches them at every sync); an envelope whose first byte this app doesn't
 * know (`newer`: a newer app's, left unread with `newer-app` and read again once this app is updated, as a file of a newer
 * format version is; the bytes alone decide it); or nothing known of the file (`pending`: read again at the next sync). Only
 * what the bytes alone decide is `unreadable`, because the mark keeps a file away for good, a past month's included:
 * - A length no sealing makes (`format`) is the transfer's: the server stores no other (`put.ts`), so the bytes were cut on the way
 *   where `relayHttp.ts` had no `Content-Length` to judge them by.
 * - Opening is deterministic: the same bytes, key and place give the same verdict on a platform that works. A platform that fails
 *   says nothing of the bytes, and on iOS it doesn't say that it failed: expo-crypto passes on whatever CryptoKit throws as the
 *   same kind of exception with a localized description, so `native/sealing.ts` answers every error as a tag that didn't verify.
 *   So bytes that fail are opened once more, and a failed tag counts only when it fails again and a file sealed right then under
 *   the same key and place opens.
 * - Past `MAX_TEXT_BYTES` inflated, or a part the package refuses, is the bytes', decided by the package's own walk before the
 *   platform inflates anything: unreadable at once, never opened twice.
 * - Anything that throws out of opening is the platform's. A throw inside gunzip or the UTF-8 decoder doesn't get here: the package
 *   reads it as `gzip` or `text` (`gzip.ts`, `text.ts`), so the platform failing there on both opens reads as `unreadable`.
 */
import { openFile, sealFile, type FileRef, type RelayPlatform, type SpaceKeys } from "@studium-autopilot/relay";
import type { SyncRead } from "../sync/backend";

type Opened = Extract<SyncRead, { kind: "ok" | "unreadable" | "newer" | "pending" }>;

const PENDING: Opened = { kind: "pending" };
/** What the package decides alone: the inflated size its walk counts before the platform inflates, and the file's parts. */
const DECIDED: ReadonlySet<string> = new Set(["too-large", "invalid-part"]);
const NEWER: Opened = { kind: "newer" };
/** What the probe seals: any text opens to itself where the platform works. */
const PROBE = "{}";

export async function openRead(
  platform: RelayPlatform,
  keys: SpaceKeys,
  ref: FileRef,
  bytes: Uint8Array,
): Promise<Opened> {
  try {
    const first = await openFile(platform, keys, ref, bytes);
    if (first.kind === "ok") return { kind: "ok", text: first.text };
    if (first.reason === "format") return PENDING;
    if (first.reason === "version") return NEWER;
    // Decided by the package's own checks, never by the platform: opening again would only spend the work twice (a bomb's walk).
    if (DECIDED.has(first.reason)) return { kind: "unreadable" };
    const again = await openFile(platform, keys, ref, bytes);
    if (again.kind === "ok") return { kind: "ok", text: again.text };
    if (again.reason !== first.reason) return PENDING;
    if (first.reason === "auth" && !(await platformOpens(platform, keys, ref))) return PENDING;
    return { kind: "unreadable" };
  } catch {
    return PENDING;
  }
}

/** Whether the platform opens what it seals now under the same key and place: then a tag that didn't verify is the bytes'. */
async function platformOpens(platform: RelayPlatform, keys: SpaceKeys, ref: FileRef): Promise<boolean> {
  const probe = await sealFile(platform, keys, ref, PROBE);
  if (probe.kind !== "sealed") return false;
  const opened = await openFile(platform, keys, ref, probe.bytes);
  return opened.kind === "ok" && opened.text === PROBE;
}
