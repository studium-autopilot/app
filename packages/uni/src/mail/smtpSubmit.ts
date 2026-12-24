/**
 * Sending one mail on a logged-in SMTP session: MAIL FROM (with SIZE= when the server offers SIZE), RCPT TO for every
 * recipient, DATA with dot-stuffing, QUIT. When the server refuses any recipient nothing is sent: the transaction is reset
 * and the refused addresses come back; a refusal at RCPT that is about the sender (Postfix gives it there) is `refused`, or the
 * student would be told to correct a right address. The session is closed in every case. A connection lost once the mail's last
 * bytes went out is `interrupted`: the server may have taken the mail; SMTP can't tell. An address that isn't valid throws a
 * `MailProtocolError` before any command goes out.
 */
import { MAIL_LIMITS } from "../config";
import { isValidAddress } from "./addresses";
import { MailProtocolError, orInterrupted } from "./failure";
import { closeSmtp, smtpCommand, smtpReply, type SmtpReply, type SmtpSession } from "./smtp";
import type { MailResult } from "./types";

const WRITE_CHUNK = 256 * 1024;

/** Lines starting with "." get a second one, the mail ends in CRLF, then the terminating ".". */
export function dotStuff(bytes: Uint8Array): Uint8Array {
  let dots = 0;
  for (let i = 0; i < bytes.length; i++) if (bytes[i] === 0x2e && (i === 0 || bytes[i - 1] === 0x0a)) dots++;
  const endsWithBreak = bytes.length >= 2 && bytes[bytes.length - 2] === 0x0d && bytes[bytes.length - 1] === 0x0a;
  const tail = Uint8Array.from(endsWithBreak ? [0x2e, 0x0d, 0x0a] : [0x0d, 0x0a, 0x2e, 0x0d, 0x0a]);
  const out = new Uint8Array(bytes.length + dots + tail.length);
  let o = 0;
  for (let i = 0; i < bytes.length; i++) {
    const byte = bytes[i] ?? 0;
    if (byte === 0x2e && (i === 0 || bytes[i - 1] === 0x0a)) out[o++] = 0x2e;
    out[o++] = byte;
  }
  out.set(tail, o);
  return out;
}

const code = (reply: SmtpReply): string => (reply.enhanced ? `${reply.code} ${reply.enhanced}` : String(reply.code));

/** A refusal of the sender's address (not the student's own, malformed, its domain unknown), whichever command it answers. */
const aboutSender = (reply: SmtpReply): boolean =>
  reply.code === 553 || reply.enhanced === "5.1.7" || reply.enhanced === "5.1.8";

/** A failure for a reply that isn't the expected one. */
function failure(reply: SmtpReply, bytes: number) {
  if (reply.code === 552) return { kind: "too-large", bytes } as const;
  if (reply.code >= 400 && reply.code < 500) return { kind: "unavailable", error: null } as const;
  return { kind: "refused", code: code(reply) } as const;
}

export async function submitMail(
  session: SmtpSession,
  envelope: { from: string; recipients: readonly string[] },
  bytes: Uint8Array,
): Promise<MailResult<null>> {
  try {
    // Checked here too, not only by the caller: a line break in an address would smuggle a command into the session.
    if (![envelope.from, ...envelope.recipients].every(isValidAddress))
      throw new MailProtocolError("SMTP invalid-address");
    if (session.sizeLimit !== null && bytes.length > session.sizeLimit)
      return { kind: "too-large", bytes: bytes.length };
    const size = session.extensions.has("SIZE") ? ` SIZE=${bytes.length}` : "";
    const mail = await smtpCommand(session, `MAIL FROM:<${envelope.from}>${size}`);
    if (mail.code !== 250) return failure(mail, bytes.length);
    const refused: string[] = [];
    for (const recipient of envelope.recipients) {
      const reply = await smtpCommand(session, `RCPT TO:<${recipient}>`);
      if (reply.code === 250 || reply.code === 251) continue;
      if (reply.code >= 500 && !aboutSender(reply)) refused.push(recipient);
      else {
        await smtpCommand(session, "RSET").catch(() => undefined);
        return failure(reply, bytes.length);
      }
    }
    if (refused.length) {
      await smtpCommand(session, "RSET").catch(() => undefined);
      return { kind: "recipients-refused", addresses: refused };
    }
    const data = await smtpCommand(session, "DATA");
    if (data.code !== 354) return failure(data, bytes.length);
    const stuffed = dotStuff(bytes);
    let at = 0;
    for (; stuffed.length - at > WRITE_CHUNK; at += WRITE_CHUNK)
      await session.socket.write(stuffed.subarray(at, at + WRITE_CHUNK));
    const done = await orInterrupted(async () => {
      await session.socket.write(stuffed.subarray(at));
      return smtpReply(session, MAIL_LIMITS.submitTimeoutMs);
    });
    return done.code === 250 ? { kind: "ok", value: null } : failure(done, bytes.length);
  } finally {
    await closeSmtp(session);
  }
}
