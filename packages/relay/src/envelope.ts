/**
 * A sync file on the relay: `0x01 ‖ IV(12) ‖ AES-256-GCM(K_file, pad(gzip(utf8(text))))` (`box.ts`, `padding.ts`). The
 * associated data is `studium-autopilot relay file v1\n<space>\n<device>\n<name>`, so a file can't be moved to another space,
 * device or name, and a changed byte fails the read. A removed device still holds S and could seal a file that inflates without
 * end, so opening inflates at most `MAX_TEXT_BYTES`, fed to gunzip in slices by the platform.
 */
import { BOX_OVERHEAD, BOX_VERSION, openBox, sealBox, type BoxFailure } from "./box";
import { gunzipFile } from "./gzip";
import type { SpaceKeys } from "./keys";
import { PAD_BLOCK, pad, unpad } from "./padding";
import { invalidFilePart, type FilePart, type FileRef } from "./parts";
import type { RelayPlatform } from "./platform";
import { decodeUtf8, startsWithByteOrderMark } from "./text";

/** 32 MiB of text: far past a heavy student's `state.json`, and the most opening ever inflates. */
export const MAX_TEXT_BYTES = 32 * 1024 * 1024;

/** What a sealed file's length always is: the box's 29 bytes around whole 4 KiB blocks. A server can refuse any other length. */
export const isSealedFileLength = (length: number): boolean =>
  Number.isSafeInteger(length) && length >= BOX_OVERHEAD + PAD_BLOCK && (length - BOX_OVERHEAD) % PAD_BLOCK === 0;

const fileAad = (platform: RelayPlatform, ref: FileRef) =>
  platform.utf8Encode(`studium-autopilot relay file v1\n${ref.space}\n${ref.device}\n${ref.name}`);

export type FileSeal =
  | { kind: "sealed"; bytes: Uint8Array }
  | { kind: "invalid"; part: FilePart }
  /** The text is longer than `MAX_TEXT_BYTES` as UTF-8: no device could open it. */
  | { kind: "too-large" }
  /** The text starts with U+FEFF, which opening refuses (`text.ts`); the sync's JSON never does. */
  | { kind: "byte-order-mark" };

export async function sealFile(
  platform: RelayPlatform,
  keys: SpaceKeys,
  ref: FileRef,
  text: string,
): Promise<FileSeal> {
  const part = invalidFilePart(ref);
  if (part) return { kind: "invalid", part };
  if (startsWithByteOrderMark(text)) return { kind: "byte-order-mark" };
  const plain = platform.utf8Encode(text);
  if (plain.length > MAX_TEXT_BYTES) return { kind: "too-large" };
  return {
    kind: "sealed",
    bytes: await sealBox(platform, keys.file, pad(await platform.gzip(plain)), fileAad(platform, ref)),
  };
}

/**
 * Why a file didn't open: `invalid-part` the ref, `format` a length no sealing makes, `version` an unknown first byte, `auth` a
 * wrong key or place or a changed byte, `padding` padding `pad` doesn't make, `too-large` past `MAX_TEXT_BYTES` inflated,
 * `gzip` not one gzip member as sealing makes it (`gzip.ts`), `text` not well-formed UTF-8 or a leading byte-order mark
 * (`text.ts`). Every device kind gives the same reason for the same bytes. Only `auth` and `version` can happen without S.
 */
export type FileFailure = BoxFailure | "invalid-part" | "padding" | "too-large" | "gzip" | "text";
export type FileOpen = { kind: "ok"; text: string } | { kind: "failed"; reason: FileFailure };

const failed = (reason: FileFailure): FileOpen => ({ kind: "failed", reason });

export async function openFile(
  platform: RelayPlatform,
  keys: SpaceKeys,
  ref: FileRef,
  bytes: Uint8Array,
): Promise<FileOpen> {
  if (invalidFilePart(ref)) return failed("invalid-part");
  if (bytes.length > 0 && bytes[0] !== BOX_VERSION) return failed("version");
  if (!isSealedFileLength(bytes.length)) return failed("format");
  const opened = await openBox(platform, keys.file, bytes, fileAad(platform, ref));
  if (opened.kind === "failed") return failed(opened.reason);
  const packed = unpad(opened.plain);
  if (packed === null) return failed("padding");
  const inflated = await gunzipFile(platform, packed, MAX_TEXT_BYTES);
  if (inflated.kind === "failed") return failed(inflated.reason);
  const text = decodeUtf8(platform, inflated.plain);
  return text === null ? failed("text") : { kind: "ok", text };
}
