/**
 * What a reply or a forward starts with: recipients, subject and the thread headers. The app writes the quote's lead-in
 * ("Am … schrieb …"); nothing here is a sentence.
 */
import type { MailAddress, MailMessage } from "./types";

export type ReplyMode = "reply" | "reply-all";

const REPLY_PREFIX = /^\s*(?:(?:re|aw|antw)\s*(?:\[\d+\]|\(\d+\))?\s*:\s*)+/i;
const FORWARD_PREFIX = /^\s*(?:(?:fwd?|wg)\s*:\s*)+/i;
const MAX_REFERENCES = 20;

const key = (address: MailAddress): string => address.address.trim().toLowerCase();

function unique(addresses: readonly MailAddress[], without: ReadonlySet<string>): MailAddress[] {
  const seen = new Set(without);
  const out: MailAddress[] = [];
  for (const address of addresses) {
    if (seen.has(key(address))) continue;
    seen.add(key(address));
    out.push(address);
  }
  return out;
}

/**
 * "reply": Reply-To, else From. "reply-all": that plus the original To, and its Cc as Cc. The student's own addresses are
 * left out. A reply to one's own mail (from the sent folder) goes to that mail's recipients, as mail programs do.
 */
export function replyRecipients(
  message: MailMessage,
  mode: ReplyMode,
  own: readonly MailAddress[],
): { to: MailAddress[]; cc: MailAddress[] } {
  const ownKeys = new Set(own.map(key));
  const from = message.summary.from;
  const fromSelf = from !== null && ownKeys.has(key(from));
  const sender = message.replyTo.length ? message.replyTo : from ? [from] : [];
  const candidates = fromSelf ? message.summary.to : mode === "reply-all" ? [...sender, ...message.summary.to] : sender;
  let to = unique(candidates, ownKeys);
  // A note to oneself has only oneself to answer.
  if (!to.length) to = unique(candidates, new Set()).slice(0, 1);
  const cc = mode === "reply-all" ? unique(message.cc, new Set([...ownKeys, ...to.map(key)])) : [];
  return { to, cc };
}

/** "Re: " once: earlier "Re:", "RE:", "AW:" (German Outlook), "Re[2]:" are folded into it. */
export function replySubject(subject: string): string {
  return `Re: ${subject.replace(REPLY_PREFIX, "").trim()}`.trimEnd();
}

/** "Fwd: " once: earlier "Fwd:", "Fw:", "WG:" (German Outlook) are folded into it. */
export function forwardSubject(subject: string): string {
  return `Fwd: ${subject.replace(FORWARD_PREFIX, "").trim()}`.trimEnd();
}

/** In-Reply-To and References for a reply: the original's References plus its Message-ID, the newest 20. */
export function replyReferences(message: MailMessage): { inReplyTo: string | null; references: string[] } {
  const ids = [...message.references, ...(message.messageId ? [message.messageId] : [])];
  const references = ids.filter((id, index) => ids.indexOf(id) === index).slice(-MAX_REFERENCES);
  return { inReplyTo: message.messageId, references };
}
