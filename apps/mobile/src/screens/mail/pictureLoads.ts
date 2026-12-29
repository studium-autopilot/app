/** Which pictures of a mail stand in its text, and loading them. Pure; `MailPictures.tsx` draws them. */
import type { MailAttachment } from "@studium-autopilot/uni";

/** What every platform's image view can draw. */
const DRAWN = /^image\/(?:png|jpe?g|gif|webp)$/;
/** Loaded without a tap, so all of a mail's pictures together stay small (encoded size); larger ones wait among the attachments. */
const PICTURES_MAX_BYTES = 3_000_000;
/** A line of a mail's layout or a counting pixel. */
const LINE = 2;

/** The pictures that belong to the text, as many as may load by themselves; the rest and the `missing` ones are attachments like any other. */
export function splitPictures(
  attachments: readonly MailAttachment[],
  missing: ReadonlySet<string>,
): {
  pictures: MailAttachment[];
  files: MailAttachment[];
} {
  const pictures: MailAttachment[] = [];
  const files: MailAttachment[] = [];
  let bytes = 0;
  for (const attachment of attachments) {
    const fits = bytes + attachment.encodedSize <= PICTURES_MAX_BYTES;
    if (attachment.inline && !missing.has(attachment.part) && DRAWN.test(attachment.mimeType) && fits) {
      bytes += attachment.encodedSize;
      pictures.push(attachment);
    } else files.push(attachment);
  }
  return { pictures, files };
}

export interface Picture {
  attachment: MailAttachment;
  uri: string;
  width: number;
  height: number;
}

/** Whether there is anything to look at: a small or narrow picture still is one, and nothing else of the page would show it. */
export const hasContent = ({ width, height }: Pick<Picture, "width" | "height">): boolean =>
  Math.min(width, height) > LINE;

/**
 * Loads each part once, whatever asks again: a picture that can't be shown becomes an attachment, which changes the list of the
 * others while they load. Null for one that didn't come or can't be drawn.
 */
export function onceEach(
  load: (attachment: MailAttachment) => Promise<Picture | null>,
): (attachment: MailAttachment) => Promise<Picture | null> {
  const loads = new Map<string, Promise<Picture | null>>();
  return (attachment) => {
    const running = loads.get(attachment.part) ?? load(attachment);
    loads.set(attachment.part, running);
    return running;
  };
}
