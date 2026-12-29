/** IMAP folder names: modified UTF-7 (RFC 3501 §5.1.3), "Entw&APw-rfe" for "Entwürfe". */
import { base64Decode } from "./bytes";

/** The name as the student knows it; a broken sequence stays as the server wrote it. */
export function decodeMailboxName(name: string): string {
  return name.replace(/&([A-Za-z0-9+,]*)-/g, (whole, coded: string) => {
    if (!coded) return "&";
    const bytes = base64Decode(coded.replace(/,/g, "/"));
    if (bytes.length < 2 || bytes.length % 2) return whole;
    let out = "";
    for (let i = 0; i < bytes.length; i += 2) out += String.fromCharCode(((bytes[i] ?? 0) << 8) | (bytes[i + 1] ?? 0));
    return out;
  });
}
