/**
 * Test support for the file formats, imported only by tests: a platform whose random bytes count up from a given byte (so a sealed
 * blob is the same on every run, a golden), hex and SHA-256 for pinning one, and a file as the device would send it.
 */
import type { Platform } from "../crypto";
import { nodePlatform } from "../testing";
import type { FileAbout } from "./fileBlob";

/** `nodePlatform` whose random bytes are `from`, `from + 1`, … (mod 256), going on from call to call. */
export function counting(from: number, platform: Platform = nodePlatform()): Platform {
  let next = from;
  const randomBytes = (length: number) => Uint8Array.from({ length }, () => next++ & 0xff);
  return { ...platform, crypto: { ...platform.crypto, randomBytes } };
}

export const hex = (bytes: Uint8Array): string =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

export const sha256Hex = async (bytes: Uint8Array): Promise<string> => hex(await nodePlatform().crypto.sha256(bytes));

/** The key, link and request the golden blobs are sealed for. */
export const FILE_KEY = new Uint8Array(32).fill(5);
export const FILE_LINK = "link-aaaaaaaaaaaaaaaaaa";
export const FILE_REQUEST = "file-bbbbbbbbbbbbbbbbbb";

/** `length` bytes that start like a PDF and go on with a pattern, and what the device says of them. */
export function testFile(length: number, name = "Testfolien 3.pdf"): { about: FileAbout; file: Uint8Array } {
  const head = new TextEncoder().encode("%PDF-1.7\n");
  const file = Uint8Array.from({ length }, (_, i) => (i < head.length ? (head[i] as number) : (i * 31 + 7) & 0xff));
  return { about: { name, type: "application/pdf", bytes: length, pages: 1 }, file };
}
