/**
 * One mail connection as the renderer uses it (packages/uni's `MailSocket` across the bridge), with rule 10 kept here, whatever
 * the renderer sends:
 * - every write passes the write guard (`writeGuard.ts`); a refusal closes the connection and nothing of that write goes out;
 * - the login and STARTTLS wait until the server answered every command before them (`owed.ts`), so no earlier answer is read as
 *   the login's; writes, STARTTLS and reads each run one at a time, in order;
 * - the login with the placeholder is written by this file: only when the login rules allow the stored password for "mail" now
 *   and no other such login is unanswered (the claim, `uni/loginWatch.ts`),
 *   with the stored user name only, the password read from the vault right before that one write, on a connection that is TLS
 *   (IMAP from the first byte, SMTP after STARTTLS, which the guard allows only after the STARTTLS line, with nothing unread);
 * - from that write on, the server's answer to it is read here for the login rules (`loginAnswer.ts`), and every byte for the
 *   renderer up to and including that answer passes the scrubber (`scrub.ts`), which then lets go of the password. When the
 *   renderer closes before the answer came, the connection stays open until it comes (at most a minute from the login), so a
 *   login's answer is never missed.
 */
import { MAIL_LIMITS, UniError, type LoginOutcome, type MailServer } from "@studium-autopilot/uni";
import type { MailClaim } from "../uni/loginWatch";
import { connectWire, type MailNet, type Wire } from "./connect";
import { createLoginAnswer, type LoginAnswer } from "./loginAnswer";
import { owedAnswers } from "./owed";
import { createScrubber } from "./scrub";
import { createWriteGuard } from "./writeGuard";

/** The stored Uni-Login, read right before the login line. */
export interface StoredLogin {
  username: string;
  password: string;
}

export interface LineDeps {
  net: MailNet;
  placeholder: string;
  readStoredLogin(): Promise<StoredLogin | null>;
  /**
   * The login rules for "mail" (`uni/loginWatch.ts`): null when the stored password may not go now. When it may, the login counts
   * as out until the claim's `answered` or `released`, so a second one meanwhile, on any connection, is refused and pauses mail.
   */
  claimStored(): Promise<MailClaim | null>;
}

export interface MailLine {
  write(bytes: Uint8Array): Promise<void>;
  /** The next bytes, never empty; null once the server closed. Throws `UniError` "timeout". */
  read(timeoutMs: number): Promise<Uint8Array | null>;
  startTls(): Promise<void>;
  /** The renderer is done with it. */
  close(): void;
  /** Settles once the connection is down; until then it counts toward the gate's limit, also while it waits for a login's answer. */
  readonly gone: Promise<void>;
}

const ANSWER_WAIT_MS = MAIL_LIMITS.readTimeoutMs;
const MAX_READ_WAIT_MS = 10 * 60_000;

/** The login line with the stored password, as packages/uni writes it. */
function loginLine(server: MailServer, tag: string | null, login: StoredLogin): { line: Buffer; token: Buffer } {
  const token = Buffer.from(
    Buffer.from(`\u0000${login.username.trim()}\u0000${login.password}`, "utf8").toString("base64"),
    "latin1",
  );
  const head = server === "imap" ? `${tag} AUTHENTICATE PLAIN ` : "AUTH PLAIN ";
  return { line: Buffer.concat([Buffer.from(head, "latin1"), token, Buffer.from("\r\n", "latin1")]), token };
}

export async function openLine(server: MailServer, deps: LineDeps): Promise<MailLine> {
  const chunks: Uint8Array[] = [];
  let ended = false;
  let closed = false;
  let failure: UniError | null = null;
  let wake: (() => void) | null = null;
  /** The login that went out and waits for its answer, its claim on the login rules, and when the wait for it ends. */
  let answer: { reader: LoginAnswer; claim: MailClaim; until: number } | null = null;
  let lingering: ReturnType<typeof setTimeout> | null = null;
  const scrubber = createScrubber();
  const guard = createWriteGuard(server, deps.placeholder);
  const owed = owedAnswers(server);
  /** The login line was written (or is being): from here the answers go to the login's reader, not to `owed`. */
  let loginWritten = false;
  let upgrading = false;
  let wire: Wire | null = null;
  let markGone = () => undefined as void;
  const gone = new Promise<void>((resolve) => (markGone = resolve));
  const destroy = () => {
    wire?.destroy();
    markGone();
  };

  const notify = () => {
    const waiting = wake;
    wake = null;
    waiting?.();
  };
  const settle = (outcome: LoginOutcome | null) => {
    const claim = answer?.claim;
    answer = null;
    // With the answer read, or none coming, nothing is left to mask: the scrubber wipes its copies of the password now.
    const rest = scrubber.disarm();
    if (rest.length > 0) chunks.push(rest);
    // No answer (the server went away first, the wait ended): as on the phone, that says nothing about the password.
    if (outcome) void claim?.answered(outcome);
    else claim?.released();
    if (lingering) {
      clearTimeout(lingering);
      destroy();
    }
  };
  wire = await connectWire(deps.net, server, {
    data(chunk) {
      if (!loginWritten) owed.heard(chunk);
      const decided = answer?.reader.feed(chunk);
      const out = scrubber.pass(decided ? chunk.subarray(0, decided.end) : chunk);
      if (out.length > 0) chunks.push(out);
      if (decided) {
        // The answer to the login was the last place a server echoes it. Masking later bytes too would let the renderer test
        // guesses (append a mail of guesses, fetch it back, see which came back as "*"), so the scrubber stops here, also for
        // what came after the answer in the same chunk (a FETCH the renderer pipelined behind the login).
        settle(decided.outcome);
        const after = chunk.subarray(decided.end);
        if (after.length > 0) chunks.push(after);
      }
      notify();
    },
    end() {
      markGone();
      if (ended) return;
      ended = true;
      const rest = scrubber.flush();
      if (rest.length > 0) chunks.push(rest);
      if (answer) settle(null);
      notify();
    },
    failed(error) {
      markGone();
      failure ??= error;
      if (answer) settle(null);
      notify();
    },
  });
  const open = wire;
  const host = open.host;

  const refuse = (): never => {
    failure = new UniError("blocked-host", { host });
    destroy();
    throw failure;
  };
  const usable = () => {
    if (failure) throw failure;
    if (ended || closed) throw new UniError("network", { host });
  };

  const writeLogin = async (tag: string | null, username: string) => {
    // A command's answer still owed would be read as the login's, and the password's masking end there.
    if (!open.secure() || !owed.settled()) return refuse();
    const claim = await deps.claimStored();
    if (!claim) return refuse();
    const login = await deps.readStoredLogin().catch((error: unknown) => {
      claim.released();
      throw error;
    });
    if (!login || !login.password || login.username.trim() !== username) {
      claim.released();
      return refuse();
    }
    const { line, token } = loginLine(server, tag, login);
    // The scrubber's own buffers (it wipes them once the answer is read or none can come); `line` and `token` are wiped below.
    scrubber.arm([Buffer.from(login.password, "utf8"), Buffer.from(token)]);
    // From here the claim ends with the answer, or with `settle(null)` when none can come.
    loginWritten = true;
    answer = { reader: createLoginAnswer(server, tag), claim, until: Date.now() + ANSWER_WAIT_MS };
    try {
      await open.write(line);
    } catch (error) {
      // Part of the login may have gone out; with the scrubber disarmed, no byte of this connection may reach the renderer.
      destroy();
      if (answer) settle(null);
      throw error;
    } finally {
      // The scrubber holds its own copies until the answer; these aren't needed after the write.
      line.fill(0);
      token.fill(0);
    }
  };

  const write = async (bytes: Uint8Array) => {
    usable();
    const verdict = guard.check(bytes);
    if (verdict.kind === "refuse") return refuse();
    if (verdict.kind === "login") return writeLogin(verdict.tag, verdict.username);
    // Counted before it goes out: the answer may arrive before the write's callback.
    if (!loginWritten) owed.wrote(bytes);
    await open.write(bytes);
  };
  const startTls = async () => {
    usable();
    if (upgrading) throw new UniError("protocol", { host });
    // Bytes that came in plain text and are unread would read as if they came over TLS (STARTTLS injection), and an answer
    // still owed would come over TLS as if it answered a command sent there.
    if (chunks.length > 0 || scrubber.holding() || !owed.settled()) throw new UniError("protocol", { host });
    if (!guard.mayStartTls()) return refuse();
    upgrading = true;
    try {
      await open.startTls();
    } finally {
      upgrading = false;
    }
    guard.secured();
  };
  const readOnce = async (timeoutMs: number): Promise<Uint8Array | null> => {
    for (;;) {
      const chunk = chunks.shift();
      if (chunk) return chunk;
      if (failure) throw failure;
      if (ended || closed) return null;
      const wait = Math.min(Math.max(timeoutMs, 1), MAX_READ_WAIT_MS);
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => {
          wake = null;
          reject(new UniError("timeout", { host }));
        }, wait);
        wake = () => (clearTimeout(timer), resolve());
      });
    }
  };

  let writing: Promise<void> = Promise.resolve();
  let reading: Promise<unknown> = Promise.resolve();

  return {
    write(bytes) {
      // One at a time, in order, so the guard sees the stream as the server will.
      const next = writing.then(() => write(bytes));
      writing = next.catch(() => undefined);
      return next;
    },
    read(timeoutMs) {
      // One at a time: a second read waiting at once would take the first one's wake-up.
      const next = reading.then(() => readOnce(timeoutMs));
      reading = next.catch(() => undefined);
      return next;
    },
    startTls() {
      // In the writes' order: no write goes out while the handshake runs, and none before it is still on its way.
      const next = writing.then(startTls);
      writing = next.catch(() => undefined);
      return next;
    },
    close() {
      if (closed) return;
      closed = true;
      notify();
      if (!answer) return destroy();
      // The wait counts from the login, as packages/uni's own read of the answer does: a renderer that gave up on it after a
      // minute finds the claim gone when it tries again, instead of a second login refused and mail paused.
      lingering = setTimeout(() => settle(null), Math.max(0, answer.until - Date.now()));
    },
    gone,
  };
}
