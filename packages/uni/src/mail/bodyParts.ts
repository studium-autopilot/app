/**
 * Which part of a mail is its readable body, and which parts are attachments, from the BODYSTRUCTURE tree.
 *
 * Body: the first text/plain or text/html part that isn't an attachment, preferring text/plain inside multipart/alternative.
 * Attachments: every other leaf, except the plain or HTML alternatives of the body. Attached mails (message/rfc822) are one
 * attachment each, never opened up. Inline images of an HTML mail count as attachments, so a pasted screenshot is never lost
 * when the plain alternative is shown.
 */
import { safeFileName } from "../ilias/fileName";
import type { BodyPart } from "./imapFetch";
import type { MailAttachment } from "./types";

/** A plain alternative under this many bytes holds a line break or nothing. */
const PLAIN_MIN_BYTES = 5;

export type BodySource = "plain" | "html" | "none";

const EXTENSIONS: Readonly<Record<string, string>> = {
  "application/pdf": "pdf",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/svg+xml": "svg",
  "text/plain": "txt",
  "text/html": "html",
  "text/calendar": "ics",
  "text/csv": "csv",
  "application/zip": "zip",
  "application/msword": "doc",
  "application/vnd.ms-excel": "xls",
  "application/vnd.ms-powerpoint": "ppt",
  "message/rfc822": "eml",
  "message/global": "eml",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
};

const declaredName = (part: BodyPart): string | null =>
  part.dispositionParams.get("filename") || part.params.get("name") || null;

function isTextBody(part: BodyPart): boolean {
  return (
    (part.type === "text/plain" || part.type === "text/html") &&
    part.disposition !== "attachment" &&
    declaredName(part) === null
  );
}

/** The body part and what it is; `part` null when the mail has no readable text. */
export function chooseBody(root: BodyPart): { part: BodyPart | null; source: BodySource } {
  const pick = (node: BodyPart, depth: number): BodyPart | null => {
    if (!node.type.startsWith("multipart/")) return isTextBody(node) ? node : null;
    if (depth > 32) return null;
    const candidates = node.children
      .map((child) => pick(child, depth + 1))
      .filter((found): found is BodyPart => found !== null);
    if (node.type === "multipart/alternative")
      // Some newsletters send an empty plain alternative beside their HTML; a short "OK" beside an empty HTML is the answer.
      return (
        candidates.find((found) => found.type === "text/plain" && found.size >= PLAIN_MIN_BYTES) ??
        candidates.find((found) => found.type === "text/html" && found.size > 0) ??
        candidates[0] ??
        null
      );
    return candidates[0] ?? null;
  };
  const part = pick(root, 0);
  return { part, source: part === null ? "none" : part.type === "text/html" ? "html" : "plain" };
}

export function findPart(root: BodyPart, number: string): BodyPart | null {
  const pending: BodyPart[] = [root];
  for (let node = pending.pop(); node; node = pending.pop()) {
    if (node.part === number && !node.type.startsWith("multipart/")) return node;
    pending.push(...node.children);
  }
  return null;
}

function fileNameOf(part: BodyPart): string {
  const mimeType = mimeTypeOf(part);
  const known = EXTENSIONS[mimeType] ?? null;
  const named = declaredName(part) ?? (part.innerSubject ? `${part.innerSubject}.eml` : null);
  if (!named) return safeFileName(`attachment-${part.part}`, known, "attachment");
  const dot = named.lastIndexOf(".");
  const extension = dot > 0 && /^[A-Za-z0-9]{1,8}$/.test(named.slice(dot + 1)) ? named.slice(dot + 1) : null;
  return safeFileName(extension ? named.slice(0, dot) : named, extension ?? known, `attachment-${part.part}`);
}

function mimeTypeOf(part: BodyPart): string {
  return /^[a-z0-9.+-]+\/[a-z0-9.+-]+$/.test(part.type) ? part.type : "application/octet-stream";
}

/** A picture of the text itself: not sent as an attachment, and marked inline or named by the HTML (Content-ID). */
const isInline = (part: BodyPart): boolean =>
  part.type.startsWith("image/") &&
  part.disposition !== "attachment" &&
  (part.disposition === "inline" || part.contentId !== null);

/** Every attachment, in the order of the mail. */
export function attachmentsOf(root: BodyPart, body: BodyPart | null): MailAttachment[] {
  const out: MailAttachment[] = [];
  const pending: { node: BodyPart; inAlternative: boolean }[] = [{ node: root, inAlternative: false }];
  for (let entry = pending.pop(); entry; entry = pending.pop()) {
    const { node, inAlternative } = entry;
    if (node.type.startsWith("multipart/")) {
      const alternative = inAlternative || node.type === "multipart/alternative";
      for (let i = node.children.length - 1; i >= 0; i--) {
        const child = node.children[i];
        if (child) pending.push({ node: child, inAlternative: alternative });
      }
      continue;
    }
    if (node === body || (inAlternative && isTextBody(node))) continue;
    out.push({
      part: node.part,
      fileName: fileNameOf(node),
      mimeType: mimeTypeOf(node),
      encodedSize: node.size,
      inline: isInline(node),
    });
  }
  return out;
}

/** Whether the list says "Anhang": a photo sent inline counts, a picture the HTML names (a logo) doesn't. */
export function hasAttachments(root: BodyPart): boolean {
  return attachmentsOf(root, chooseBody(root).part).some(
    ({ inline, part }) => !inline || findPart(root, part)?.contentId === null,
  );
}
