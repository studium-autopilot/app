/**
 * What a new mail starts with (a reply, a forward, a mailto link, a draft taken up again), whether the student changed it, and
 * what looks forgotten before it goes out. Pure; the sheet is `ComposeForm.tsx`.
 */
import {
  forwardSubject,
  replyRecipients,
  replyReferences,
  replySubject,
  type MailAddress,
  type MailMessage,
  type OutgoingAttachment,
} from "@studium-autopilot/uni";
import { addressField, forwarded, quoted, replyIntro } from "./mailText";
import type { MailLink } from "./mailto";

export type ComposeMode = "neu" | "antworten" | "allen" | "weiterleiten" | "entwurf";

export const composeMode = (modus: string | undefined): ComposeMode =>
  (["antworten", "allen", "weiterleiten", "entwurf"] as const).find((mode) => mode === modus) ?? "neu";

/** An attachment of the new mail: picked from Files, or one of the original's (a forward, a draft), fetched when sending. */
export type ComposeFile =
  | { kind: "picked"; file: OutgoingAttachment }
  | { kind: "original"; part: string; fileName: string; mimeType: string; encodedSize: number };

export interface ComposeFields {
  to: string;
  cc: string;
  bcc: string;
  subject: string;
  text: string;
  files: readonly ComposeFile[];
}

export const fileSizeOf = (file: ComposeFile): number =>
  file.kind === "picked" ? file.file.bytes.length : Math.round((file.encodedSize * 3) / 4);

/** The line that parts a signature from the text in every mail program (RFC 3676 §4.3), its space included. */
const SIGNATURE_LINE = "-- ";
const FORWARD_LINE = /^-{4,} ?Weitergeleitete Nachricht/m;

const signed = (signature: string | null) => (signature ? `\n\n${SIGNATURE_LINE}\n${signature}` : "");

const originalFiles = (original: MailMessage): ComposeFile[] =>
  original.attachments.map(({ part, fileName, mimeType, encodedSize }) => ({
    kind: "original",
    part,
    fileName,
    mimeType,
    encodedSize,
  }));

export function startFields(
  mode: ComposeMode,
  original: MailMessage | null,
  link: MailLink,
  signature: string | null,
): ComposeFields {
  if (!original || mode === "neu") return { ...link, text: `${link.text}${signed(signature)}`, files: [] };
  const { summary } = original;
  if (mode === "entwurf") {
    return {
      to: addressField(summary.to),
      cc: addressField(original.cc),
      bcc: addressField(original.bcc),
      subject: summary.subject,
      text: original.text,
      files: originalFiles(original),
    };
  }
  if (mode === "weiterleiten") {
    return {
      to: "",
      cc: "",
      bcc: "",
      subject: forwardSubject(summary.subject),
      text: `${signed(signature)}\n\n${forwarded(summary, original.text)}`,
      files: originalFiles(original),
    };
  }
  // A reply to one's own sent mail goes to its recipients; the student's address leaves reply-all once the sheet knows it.
  const own: MailAddress[] = summary.folder === "sent" && summary.from ? [summary.from] : [];
  const recipients = replyRecipients(original, mode === "allen" ? "reply-all" : "reply", own);
  return {
    to: addressField(recipients.to),
    cc: addressField(recipients.cc),
    bcc: "",
    subject: replySubject(summary.subject),
    text: `${signed(signature)}\n\n${quoted(replyIntro(summary.receivedAt, summary.from), original.text)}`,
    files: [],
  };
}

/** The headers that keep a reply in its conversation; a draft of a reply keeps those it was stored with. */
export function threadOf(
  mode: ComposeMode,
  original: MailMessage | null,
): { inReplyTo: string | null; references: readonly string[] } {
  if (original && (mode === "antworten" || mode === "allen")) return replyReferences(original);
  if (original && mode === "entwurf") return { inReplyTo: original.inReplyTo, references: original.references };
  return { inReplyTo: null, references: [] };
}

/** Whether closing would lose something the student did. */
export function changed(start: ComposeFields, now: ComposeFields): boolean {
  const texts = (["to", "cc", "bcc", "subject", "text"] as const).some((key) => start[key].trim() !== now[key].trim());
  return texts || start.files.length !== now.files.length || start.files.some((file, i) => file !== now.files[i]);
}

/** The attachments with the picked ones after them; the mail may have changed since the choice began. */
export const withFiles = (fields: ComposeFields, picked: readonly ComposeFile[]): ComposeFields => ({
  ...fields,
  files: [...fields.files, ...picked],
});

export const withoutFile = (fields: ComposeFields, file: ComposeFile): ComposeFields => ({
  ...fields,
  files: fields.files.filter((other) => other !== file),
});

/**
 * Whether the student wrote another address at Von into a draft, which keeps its own. A new mail with nothing else in it is not
 * worth a question for that. `known`: the one the app filled in.
 */
export const senderChanged = (mode: ComposeMode, known: string, now: string): boolean =>
  mode === "entwurf" && known.trim() !== now.trim();

/** What the student wrote themself: without quoted lines, the forwarded mail and the signature. */
export function ownWords(text: string): string {
  const [before = ""] = text.split(FORWARD_LINE);
  const lines = before.split("\n").filter((line) => !line.startsWith(">"));
  const end = lines.indexOf(SIGNATURE_LINE);
  return (end < 0 ? lines : lines.slice(0, end)).join("\n");
}

const ATTACHMENT_WORDS =
  /(?:^|[^\p{L}])(?:anbei|angehängt\p{L}*|angefügt\p{L}*|beigefügt\p{L}*|(?:im|als|der|den|dem|einen?) anhang|attached|attachment|enclosed)(?=$|[^\p{L}])/iu;

export type Forgotten = "subject" | "attachment";

/** What looks forgotten: worth one question before sending, never a refusal. */
export function forgotten(fields: ComposeFields): Forgotten[] {
  return [
    ...(fields.subject.trim() ? [] : (["subject"] as const)),
    ...(!fields.files.length && ATTACHMENT_WORDS.test(ownWords(fields.text)) ? (["attachment"] as const) : []),
  ];
}

/** The question's words; null when nothing looks forgotten. */
export function forgottenText(what: readonly Forgotten[]): string | null {
  if (!what.length) return null;
  if (what.length > 1) return "Der Betreff fehlt, und du schreibst von einem Anhang, aber es ist keiner dabei.";
  return what[0] === "subject"
    ? "Die Mail hat keinen Betreff."
    : "Du schreibst von einem Anhang, aber es ist keiner dabei.";
}
