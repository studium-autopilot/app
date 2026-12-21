/**
 * What a mail server answered to the login the gate wrote with the stored password, read by the main process itself from the bytes
 * as they arrive (whether or not the renderer reads them), the way packages/uni's `openImap` and `openSmtp` read it: accepted,
 * rejected, the server unavailable, or anything else (unclear). The outcome goes to the login rules (`uni/loginWatch.ts`).
 */
import type { LoginOutcome, MailServer } from "@studium-autopilot/uni";

/** An answer longer than this without the line that decides is unclear, untagged IMAP data counted in. */
const MAX_ANSWER = 64 * 1024;

const OK: LoginOutcome = { kind: "ok", passwordSent: true };
const REJECTED: LoginOutcome = { kind: "rejected" };
const UNCLEAR: LoginOutcome = { kind: "unclear", passwordSent: true, step: "password", trace: "desktop-mail" };
const unavailable = (status: number | null): LoginOutcome => ({
  kind: "unavailable",
  passwordSent: true,
  step: "password",
  status,
  error: null,
  trace: "desktop-mail",
});

const FAILED = /authentication fail/i;

/** The tagged answer `<tag> OK|NO|BAD [CODE …] text`. */
function imapOutcome(rest: string): LoginOutcome {
  const match = /^(OK|NO|BAD)\b(?: \[([A-Za-z-]+)[^\]]*\])?(.*)$/i.exec(rest);
  if (!match) return UNCLEAR;
  const status = (match[1] ?? "").toUpperCase();
  const code = (match[2] ?? "").toUpperCase();
  if (status === "OK") return OK;
  if (status === "NO" && (code === "AUTHENTICATIONFAILED" || FAILED.test(match[3] ?? ""))) return REJECTED;
  if (status === "NO" && code === "UNAVAILABLE") return unavailable(null);
  return UNCLEAR;
}

/** The last line of an SMTP reply and the text of all its lines. */
function smtpOutcome(code: number, text: string): LoginOutcome {
  if (code === 235) return OK;
  if (code === 535 && (/(^|\s)5\.7\.8(\s|$)/.test(text) || FAILED.test(text))) return REJECTED;
  if (code >= 400 && code < 500) return unavailable(code);
  return UNCLEAR;
}

/** The answer is complete: what it says, and how many bytes of the chunk that completed it belong to it. */
export interface LoginDecided {
  outcome: LoginOutcome;
  /** The bytes of the chunk up to and including the answer's last line end; the rest came after the answer. */
  end: number;
}

export interface LoginAnswer {
  /** Feeds the next bytes from the server; once the answer is complete, what decided it, else null. */
  feed(chunk: Uint8Array): LoginDecided | null;
}

/** For IMAP the tag of the AUTHENTICATE line; null for SMTP. */
export function createLoginAnswer(server: MailServer, tag: string | null): LoginAnswer {
  let pending = "";
  let smtpText = "";
  let done = false;
  let total = 0;
  return {
    feed(chunk) {
      if (done) return null;
      total += chunk.length;
      // latin1 keeps one character per byte, so offsets in `pending` are byte offsets.
      const carried = pending.length;
      pending += Buffer.from(chunk).toString("latin1");
      let taken = 0;
      const finish = (outcome: LoginOutcome): LoginDecided => {
        done = true;
        return { outcome, end: taken - carried };
      };
      for (let end = pending.indexOf("\n"); end >= 0; end = pending.indexOf("\n")) {
        const line = pending.slice(0, end).replace(/\r$/, "");
        pending = pending.slice(end + 1);
        taken += end + 1;
        if (server === "imap") {
          // Only the login's own tag decides: untagged data, a "+" (the server ignored the initial response; the client cancels) and
          // any other tag don't (the line holds the login back until earlier commands were answered, `owed.ts`).
          if (tag === null || !line.startsWith(`${tag} `)) continue;
          return finish(imapOutcome(line.slice(tag.length + 1)));
        }
        const reply = /^(\d{3})([ -]?)(.*)$/.exec(line);
        if (!reply) return finish(UNCLEAR);
        smtpText += ` ${reply[3] ?? ""}`;
        if (reply[2] !== "-") return finish(smtpOutcome(Number(reply[1]), smtpText));
      }
      if (total <= MAX_ANSWER && pending.length + smtpText.length <= MAX_ANSWER) return null;
      // Too long to be an answer: the whole chunk counts as part of it.
      taken = carried + chunk.length;
      return finish(UNCLEAR);
    },
  };
}
