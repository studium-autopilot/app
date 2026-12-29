/**
 * One IMAP connection: tagged commands one at a time through the mail throttle, untagged data collected per command, EXISTS
 * tracked for the selected folder, and APPEND with a synchronizing literal. A "* BYE", the end of the stream or any error
 * leaves the connection closed; the caller connects again. The login (`openImap`) is the only place the password is written.
 */
import type { Clock } from "@studium-autopilot/core";
import { MAIL_LIMITS } from "../config";
import { isUniError } from "../errors";
import type { Throttle } from "../http/throttle";
import { createLoginTrace, type Credentials, type LoginOutcome } from "../login/types";
import { base64Encode, byteStringToBytes, utf8Encode } from "./bytes";
import { MailClosedError, MailProtocolError } from "./failure";
import { codeWord, parseResponse, type ImapResponse, type ImapStatus } from "./imapParse";
import { createByteReader, readResponse } from "./imapReader";
import type { MailSocket, MailSockets } from "./types";

export type ImapData = Extract<ImapResponse, { kind: "data" }>;

export interface ImapReply {
  status: ImapStatus;
  /** The tagged response's code ("TRYCREATE", "APPENDUID 1 2"); never its text. */
  code: string | null;
  data: ImapData[];
}

export interface ImapConnection {
  readonly capabilities: ReadonlySet<string>;
  /** The selected folder (as the server names it), its mode and its number of mails. */
  selected: { name: string; readOnly: boolean; exists: number } | null;
  readonly closed: boolean;
  readonly lastUsedAt: number;
  /** One command without its tag; `name` is the command word for signatures ("UID FETCH"). */
  command(text: string, name: string): Promise<ImapReply>;
  /** APPEND `bytes` to `mailbox` (already quoted) with `flags` ("(\Seen)"). */
  append(mailbox: string, flags: string, bytes: Uint8Array): Promise<ImapReply>;
  /** LOGOUT (briefly waited for) and close; never throws. */
  logout(): Promise<void>;
}

export interface ImapDeps {
  sockets: MailSockets;
  credentials: Credentials;
  clock: Clock;
  throttle: Throttle;
}

const WRITE_CHUNK = 256 * 1024;
const LOGOUT_TIMEOUT_MS = 5_000;

/** A mailbox name as an IMAP quoted string; names from LIST are 7-bit (modified UTF-7). */
export function quoteMailbox(name: string): string {
  if (!/^[\x20-\x7e]+$/.test(name)) throw new MailProtocolError("mailbox name");
  return `"${name.replace(/["\\]/g, "\\$&")}"`;
}

function capabilitiesOf(words: readonly string[]): Set<string> {
  return new Set(words.map((word) => word.toUpperCase()));
}

function createConnection(socket: MailSocket, deps: ImapDeps) {
  const reader = createByteReader(socket, MAIL_LIMITS.responseMaxBytes);
  let counter = 0;
  let closed = false;
  /** The server said BYE: the connection ends after the current command. */
  let closing = false;
  let lastUsedAt = deps.clock.now();
  const state = { capabilities: new Set<string>(), selected: null as ImapConnection["selected"] };

  const shut = (): void => {
    if (closed) return;
    closed = true;
    state.selected = null;
    void socket.close().catch(() => undefined);
  };
  const write = async (bytes: Uint8Array): Promise<void> => {
    for (let i = 0; i < bytes.length; i += WRITE_CHUNK)
      await socket.write(bytes.subarray(i, Math.min(bytes.length, i + WRITE_CHUNK)));
  };
  const next = async (timeoutMs: number = MAIL_LIMITS.readTimeoutMs): Promise<ImapResponse> => {
    const raw = await readResponse(reader, timeoutMs, MAIL_LIMITS.responseMaxBytes);
    if (!raw) throw new MailClosedError();
    return parseResponse(raw);
  };

  /** Reads to the tagged response of `tag`; `onContinuation` answers a "+" (APPEND's literal), at most once. */
  const untilTagged = async (
    tag: string,
    name: string,
    onContinuation: (() => Promise<void>) | null,
    timeoutMs?: number,
  ) => {
    const data: ImapData[] = [];
    for (;;) {
      const response = await next(timeoutMs);
      if (response.kind === "tagged") {
        if (response.tag !== tag) throw new MailProtocolError(`${name} foreign tag`);
        // The text only for telling a rejected login apart; it never leaves this module.
        return {
          reply: { status: response.status, code: response.code, data } satisfies ImapReply,
          text: response.text,
        };
      }
      if (response.kind === "continuation") {
        if (!onContinuation) throw new MailProtocolError(`${name} continuation`);
        const answer = onContinuation;
        onContinuation = null;
        await answer();
      } else if (response.kind === "status") {
        // The server is closing the connection; whatever comes next, it can't be used again.
        if (response.status === "BYE") closing = true;
      } else {
        if (response.name === "EXISTS" && state.selected && response.number !== null)
          state.selected.exists = response.number;
        if (response.name === "CAPABILITY")
          state.capabilities = capabilitiesOf(response.values.filter((v): v is string => typeof v === "string"));
        data.push(response);
      }
    }
  };

  /** Writes a tagged command and reads its answer under the throttle; any failure closes the connection. */
  const run = async (
    line: (tag: string) => Uint8Array,
    name: string,
    onContinuation: (() => Promise<void>) | null,
    timeoutMs?: number,
  ) => {
    if (closed) throw new MailClosedError();
    const release = await deps.throttle.acquire();
    try {
      const tag = `a${++counter}`;
      await write(line(tag));
      const result = await untilTagged(tag, name, onContinuation, timeoutMs);
      if (closing) shut();
      return result;
    } catch (error) {
      shut();
      throw error;
    } finally {
      lastUsedAt = deps.clock.now();
      release();
    }
  };

  const connection: ImapConnection = {
    get capabilities() {
      return state.capabilities;
    },
    get selected() {
      return state.selected;
    },
    set selected(value) {
      state.selected = value;
    },
    get closed() {
      return closed || closing;
    },
    get lastUsedAt() {
      return lastUsedAt;
    },
    async command(text, name) {
      return (await run((tag) => byteStringToBytes(`${tag} ${text}\r\n`), name, null)).reply;
    },
    async append(mailbox, flags, bytes) {
      const literal = async (): Promise<void> => {
        await write(bytes);
        await write(byteStringToBytes("\r\n"));
      };
      const line = (tag: string) => byteStringToBytes(`${tag} APPEND ${mailbox} ${flags} {${bytes.length}}\r\n`);
      return (await run(line, "APPEND", literal, MAIL_LIMITS.submitTimeoutMs)).reply;
    },
    async logout() {
      if (!closed)
        await run((tag) => byteStringToBytes(`${tag} LOGOUT\r\n`), "LOGOUT", null, LOGOUT_TIMEOUT_MS).catch(
          () => undefined,
        );
      shut();
    },
  };
  return { connection, state, next, run, write, shut };
}

type Opened = { outcome: LoginOutcome; connection: ImapConnection | null };

/**
 * Connects to the IMAP server and logs in with AUTHENTICATE PLAIN and SASL-IR, the password read right before that one
 * write. Never LOGIN, never a second attempt on the same connection. The connection comes back only with an "ok".
 */
export async function openImap(deps: ImapDeps): Promise<Opened> {
  const username = deps.credentials.username.trim();
  if (!username) return { outcome: { kind: "missing-credentials" }, connection: null };
  const trace = createLoginTrace();
  let passwordSent = false;
  let socket: MailSocket;
  try {
    socket = await deps.sockets.open("imap");
  } catch (error) {
    if (!isUniError(error)) throw error;
    trace.add("start", 0, "connect");
    return {
      outcome: {
        kind: "unavailable",
        passwordSent,
        step: "start",
        status: null,
        error: error.kind,
        trace: trace.toString(),
      },
      connection: null,
    };
  }
  const { connection, state, next, run, write, shut } = createConnection(socket, deps);
  const failed = (outcome: LoginOutcome): Opened => {
    void connection.logout();
    return { outcome, connection: null };
  };
  const unclear = (detail: string): Opened =>
    failed({
      kind: "unclear",
      passwordSent,
      step: passwordSent ? "password" : "start",
      trace: `${trace.toString()} [${detail}]`,
    });

  try {
    const greeting = await next();
    trace.add("start", 0, greeting.kind === "status" ? `greeting-${greeting.status.toLowerCase()}` : "greeting-other");
    if (greeting.kind === "status" && greeting.status === "BYE") {
      shut();
      return {
        outcome: {
          kind: "unavailable",
          passwordSent,
          step: "start",
          status: null,
          error: null,
          trace: trace.toString(),
        },
        connection: null,
      };
    }
    if (greeting.kind !== "status" || greeting.status !== "OK") return unclear("greeting");
    if (codeWord(greeting.code) === "CAPABILITY")
      state.capabilities = capabilitiesOf((greeting.code ?? "").split(" ").slice(1));
    else {
      const reply = (await run((tag) => byteStringToBytes(`${tag} CAPABILITY\r\n`), "CAPABILITY", null)).reply;
      trace.add("start", 0, `capability-${reply.status.toLowerCase()}`);
    }
    if (!state.capabilities.has("AUTH=PLAIN") || !state.capabilities.has("SASL-IR")) return unclear("no-auth-plain");

    const password = await deps.credentials.readPassword();
    if (!password) return failed({ kind: "missing-credentials" });
    passwordSent = true;
    const { reply, text } = await run(
      (tag) =>
        byteStringToBytes(
          `${tag} AUTHENTICATE PLAIN ${base64Encode(utf8Encode(`\u0000${username}\u0000${password}`))}\r\n`,
        ),
      "AUTHENTICATE",
      // A "+" means the server ignored the initial response: cancel; the tagged answer that follows reads as unclear.
      () => write(byteStringToBytes("*\r\n")),
    );
    trace.add("password", 0, `auth-${reply.status.toLowerCase()}`);
    if (reply.status === "OK") {
      if (codeWord(reply.code) === "CAPABILITY")
        state.capabilities = capabilitiesOf((reply.code ?? "").split(" ").slice(1));
      return { outcome: { kind: "ok", passwordSent }, connection };
    }
    const code = codeWord(reply.code);
    if (reply.status === "NO" && (code === "AUTHENTICATIONFAILED" || /authentication fail/i.test(text)))
      return failed({ kind: "rejected" });
    if (reply.status === "NO" && code === "UNAVAILABLE") {
      return failed({
        kind: "unavailable",
        passwordSent,
        step: "password",
        status: null,
        error: null,
        trace: trace.toString(),
      });
    }
    return unclear(code ? `auth-${code.toLowerCase()}` : "auth");
  } catch (error) {
    shut();
    const step = passwordSent ? "password" : "start";
    if (isUniError(error) || error instanceof MailClosedError) {
      trace.add(step, 0, isUniError(error) ? error.kind : "closed");
      const kind = isUniError(error) ? error.kind : null;
      return {
        outcome: { kind: "unavailable", passwordSent, step, status: null, error: kind, trace: trace.toString() },
        connection: null,
      };
    }
    if (error instanceof MailProtocolError)
      return {
        outcome: { kind: "unclear", passwordSent, step, trace: `${trace.toString()} [${error.signature}]` },
        connection: null,
      };
    throw error;
  }
}
