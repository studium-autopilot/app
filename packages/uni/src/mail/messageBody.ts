/** The readable body of a mail from the bytes of its body part: transfer encoding, charset, then plain or HTML blocks. */
import { MAIL_LIMITS } from "../config";
import type { BodySource } from "./bodyParts";
import { decodeCharset } from "./charsets";
import { htmlToBlocks } from "./htmlBlocks";
import type { BodyPart } from "./imapFetch";
import { plainToBlocks, type BodyText } from "./plainBlocks";
import { decodeTransfer } from "./transferEncoding";
import type { MailTextPart } from "./types";

const LIMITS = { maxChars: MAIL_LIMITS.textMaxChars, maxBlocks: MAIL_LIMITS.blocksMax };

/** The start of a listed mail's text, for its preview; the encoding is all it needs to know of the part. */
export function readTextPart(part: MailTextPart, raw: Uint8Array | null, cut: boolean): BodyText {
  if (!raw) return { blocks: [], text: "", truncated: cut };
  const text = decodeCharset(decodeTransfer(raw, part.encoding), part.charset);
  return part.html ? htmlToBlocks(text, LIMITS) : plainToBlocks(text, { flowed: false, delSp: false }, LIMITS);
}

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
