/**
 * What the renderer may write to a mail server (AGENTS.md › Promises). The renderer holds only the placeholder for the stored password
 * (`store/secrets.ts`), so packages/uni's login sends `base64("\0user\0<placeholder>")`. This guard recognises exactly that login
 * and nothing else as the place for the password:
 * - IMAP: one write that is the whole line `<tag> AUTHENTICATE PLAIN <base64>`, while only CAPABILITY, NOOP or LOGOUT came before
 *   on the connection (TLS from the first byte), under a tag none of them used: the main process reads the first line with the
 *   login's tag as the login's answer (`loginAnswer.ts`), so an earlier command's "OK" under that tag would pass for a login that
 *   worked;
 * - SMTP: one write that is the whole line `AUTH PLAIN <base64>`, after STARTTLS, while only EHLO, HELO, NOOP, RSET or QUIT came
 *   after it. Before STARTTLS only EHLO, HELO, STARTTLS, NOOP, RSET and QUIT may go out, as whole lines; STARTTLS alone in its
 *   write, and nothing after it until the handshake.
 * The connection holds the login back until every command before it was answered (`line.ts`): an answer still owed would
 * otherwise be read as the login's.
 * The base64 must decode to an empty authorisation name, a user name and exactly the placeholder; the gate then writes the line
 * itself with the stored password (`line.ts`). Any other login (another mechanism, IMAP LOGIN, a password of the renderer's own),
 * a login line in any other place, and the placeholder anywhere else, plain or in base64 at any offset, also split across writes,
 * are refused before a byte is written. After the login the renderer's commands pass, minus the placeholder.
 */
import type { MailServer } from "@studium-autopilot/uni";

export type WriteVerdict =
  | { kind: "pass" }
  /** The login with the placeholder: `tag` for IMAP, null for SMTP; `username` as the renderer wrote it. */
  | { kind: "login"; tag: string | null; username: string }
  | { kind: "refuse" };

const CRLF = "\r\n";
const BASE64 = "([A-Za-z0-9+/]+={0,2})";
const IMAP_LOGIN = new RegExp(`^([A-Za-z0-9]{1,32}) AUTHENTICATE PLAIN ${BASE64}\r\n$`);
const SMTP_LOGIN = new RegExp(`^AUTH PLAIN ${BASE64}\r\n$`);
const HELLO = "(?:EHLO|HELO) [!-~]{1,255}";
const IMAP_BEFORE_LOGIN = /^[A-Za-z0-9]{1,32} (?:CAPABILITY|NOOP|LOGOUT)$/;
const SMTP_PLAIN = new RegExp(`^(?:${HELLO}|STARTTLS|NOOP|RSET|QUIT)$`);
const SMTP_BEFORE_LOGIN = new RegExp(`^(?:${HELLO}|NOOP|RSET|QUIT)$`);

/**
 * The placeholder as bytes, and the part of its base64 that is the same whatever comes before it, for each of the three offsets
 * a base64 run can start at: so it is found inside any base64 text (a PLAIN line elsewhere, an encoded mail part).
 */
export function placeholderPatterns(placeholder: string): Buffer[] {
  const raw = Buffer.from(placeholder, "utf8");
  const encoded = [0, 1, 2].map((offset) => {
    const text = Buffer.concat([Buffer.alloc(offset), raw]).toString("base64");
    return Buffer.from(text.slice(Math.ceil((offset * 8) / 6), Math.floor(((offset + raw.length) * 8) / 6)), "latin1");
  });
  return [raw, ...encoded];
}

/** The user name of a PLAIN response that carries exactly the placeholder, else null. Only canonical base64 and UTF-8. */
function plainUser(base64: string, placeholder: string): string | null {
  const raw = Buffer.from(base64, "base64");
  if (raw.toString("base64") !== base64) return null;
  const text = raw.toString("utf8");
  if (!Buffer.from(text, "utf8").equals(raw)) return null;
  const parts = text.split("\u0000");
  if (parts.length !== 3 || parts[0] !== "" || parts[2] !== placeholder || !parts[1]) return null;
  return parts[1];
}

export interface WriteGuard {
  /** The verdict on the renderer's next write; a refusal is final, the gate closes the connection. */
  check(bytes: Uint8Array): WriteVerdict;
  /** STARTTLS may start now: SMTP, still plain, and STARTTLS was the last line written. */
  mayStartTls(): boolean;
  /** STARTTLS succeeded. */
  secured(): void;
}

export function createWriteGuard(server: MailServer, placeholder: string): WriteGuard {
  const patterns = placeholderPatterns(placeholder);
  const keep = Math.max(...patterns.map((pattern) => pattern.length)) - 1;
  let tail = Buffer.alloc(0);
  /** `starting`: STARTTLS was written, nothing more may go until the handshake. */
  let phase: "plain" | "starting" | "before-login" | "after-login" | "refused" =
    server === "imap" ? "before-login" : "plain";
  /** IMAP tags of the commands before the login, compared without case (a server may too). */
  const usedTags = new Set<string>();

  const refuse = (): WriteVerdict => {
    phase = "refused";
    return { kind: "refuse" };
  };
  const holdsPlaceholder = (bytes: Buffer): boolean => {
    const window = Buffer.concat([tail, bytes]);
    tail = window.subarray(Math.max(0, window.length - keep));
    return patterns.some((pattern) => window.includes(pattern));
  };

  return {
    check(bytes) {
      if (phase === "refused" || phase === "starting") return refuse();
      const buffer = Buffer.from(bytes);
      let startsTls = false;
      if (phase !== "after-login") {
        const text = buffer.toString("latin1");
        const login = (server === "imap" ? IMAP_LOGIN : SMTP_LOGIN).exec(text);
        if (login) {
          const user = phase === "before-login" ? plainUser(login[server === "imap" ? 2 : 1] ?? "", placeholder) : null;
          if (user === null) return refuse();
          if (server === "imap" && usedTags.has((login[1] ?? "").toLowerCase())) return refuse();
          phase = "after-login";
          tail = Buffer.alloc(0);
          return { kind: "login", tag: server === "imap" ? (login[1] ?? null) : null, username: user };
        }
        if (!text.endsWith(CRLF)) return refuse();
        const lines = text.slice(0, -CRLF.length).split(CRLF);
        const allowed = phase === "plain" ? SMTP_PLAIN : server === "imap" ? IMAP_BEFORE_LOGIN : SMTP_BEFORE_LOGIN;
        if (!lines.every((line) => allowed.test(line))) return refuse();
        // STARTTLS alone: a line after it would reach the server in plain text while it starts TLS.
        if (lines.includes("STARTTLS") && lines.length !== 1) return refuse();
        if (server === "imap") for (const line of lines) usedTags.add((line.split(" ")[0] ?? "").toLowerCase());
        startsTls = lines[0] === "STARTTLS";
      }
      if (holdsPlaceholder(buffer)) return refuse();
      if (startsTls) phase = "starting";
      return { kind: "pass" };
    },
    mayStartTls: () => server === "smtp" && phase === "starting",
    secured() {
      if (phase === "starting") phase = "before-login";
    },
  };
}
