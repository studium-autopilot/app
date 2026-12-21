/** The readable body of a mail from the bytes of its body part: transfer encoding, charset, then plain or HTML blocks. */
import { MAIL_LIMITS } from "../config";
import type { BodySource } from "./bodyParts";
import { decodeCharset } from "./charsets";
import { htmlToBlocks } from "./htmlBlocks";
import type { BodyPart } from "./imapFetch";
import { plainToBlocks, type BodyText } from "./plainBlocks";
import { decodeTransfer } from "./transferEncoding";

const LIMITS = { maxChars: MAIL_LIMITS.textMaxChars, maxBlocks: MAIL_LIMITS.blocksMax };

/** `cut`: only the first `MAIL_LIMITS.bodyMaxBytes` of the part were fetched. */
export function readBody(part: BodyPart | null, source: BodySource, raw: Uint8Array | null, cut: boolean): BodyText {
  if (!part || source === "none" || !raw) return { blocks: [], text: "", truncated: cut };
  const text = decodeCharset(decodeTransfer(raw, part.encoding), part.params.get("charset") ?? null);
  const body =
    source === "html"
      ? htmlToBlocks(text, LIMITS)
      : plainToBlocks(
          text,
          {
            flowed: (part.params.get("format") ?? "").toLowerCase() === "flowed",
            delSp: (part.params.get("delsp") ?? "").toLowerCase() === "yes",
          },
          LIMITS,
        );
  return { ...body, truncated: body.truncated || cut };
}
