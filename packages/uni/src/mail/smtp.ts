/**
 * The SMTP connection up to a logged-in session (RFC 6409 submission on the "smtp" socket): greeting, EHLO, STARTTLS, EHLO
 * again, AUTH PLAIN. The password goes out only in the AUTH line and only after STARTTLS succeeded: without STARTTLS in the
 * first EHLO, or when it fails, the login stops before any credential is written. Bytes that arrive between the STARTTLS
 * answer and the handshake stop it too: a plain-text answer slipped in ahead of TLS must never be read as the server's.
 *
 * Sending (MAIL, RCPT, DATA) is in `smtpSubmit.ts`, so a read-only check can use this file without being able to send.
 * The EHLO name is a neutral address literal, so nothing about the device goes out. Reply texts are read only to recognise a
 * rejected login and the extensions; they never leave this file.
 */
import { MAIL_LIMITS } from "../config";
import { isUniError, type UniErrorKind } from "../errors";
import { createLoginTrace, type Credentials, type LoginOutcome, type LoginStep } from "../login/types";
import { base64Encode, byteStringToBytes, utf8Encode } from "./bytes";
import { MailClosedError, MailProtocolError } from "./failure";
import { createByteReader, type ByteReader } from "./imapReader";
import type { MailSocket, MailSockets } from "./types";

export const EHLO_NAME = "[127.0.0.1]";
const MAX_LINES = 100;
const QUIT_TIMEOUT_MS = 5_000;

export interface SmtpReply {
  code: number;
  /** The enhanced status code ("5.7.8"), when the server gives one. */
  enhanced: string | null;
}

export interface SmtpChannel {
  socket: MailSocket;
  reader: ByteReader;
}

export interface SmtpSession extends SmtpChannel {
  /** EHLO keywords after STARTTLS, upper case ("SIZE", "8BITMIME"). */
  extensions: ReadonlySet<string>;
  /** The server's SIZE limit in bytes; null when it names none. */
  sizeLimit: number | null;
}

interface Answer extends SmtpReply {
  lines: string[];
}

async function readReply(reader: ByteReader, timeoutMs: number): Promise<Answer> {
  const lines: string[] = [];
  for (;;) {
    const line = await reader.line(timeoutMs);
    if (line === null) throw new MailClosedError();
    const match = /^(\d{3})([ -])(.*)$/.exec(line) ?? /^(\d{3})()$/.exec(line);
    if (!match || lines.length >= MAX_LINES) throw new MailProtocolError("smtp reply");
    lines.push(match[3] ?? "");
    if (match[2] !== "-") {
      const enhanced = /^([245]\.\d{1,3}\.\d{1,3})(?:\s|$)/.exec(lines[0] ?? "")?.[1] ?? null;
      return { code: Number(match[1]), enhanced, lines };
    }
  }
}

async function exchange(channel: SmtpChannel, line: string, timeoutMs: number): Promise<Answer> {
  await channel.socket.write(byteStringToBytes(`${line}\r\n`));
  return readReply(channel.reader, timeoutMs);
}

/** One command line and its reply code. */
export async function smtpCommand(
  channel: SmtpChannel,
  line: string,
  timeoutMs: number = MAIL_LIMITS.readTimeoutMs,
): Promise<SmtpReply> {
  const { code, enhanced } = await exchange(channel, line, timeoutMs);
  return { code, enhanced };
}

/** The reply after bytes written without a command line (DATA's content). */
export async function smtpReply(channel: SmtpChannel, timeoutMs: number): Promise<SmtpReply> {
  const { code, enhanced } = await readReply(channel.reader, timeoutMs);
  return { code, enhanced };
}

/** QUIT, briefly waited for, and close; never throws. */
export async function closeSmtp(channel: SmtpChannel): Promise<void> {
  await smtpCommand(channel, "QUIT", QUIT_TIMEOUT_MS).catch(() => undefined);
  await channel.socket.close().catch(() => undefined);
}

/** EHLO's keywords and their arguments, upper case. */
function extensionsOf(answer: Answer): Map<string, string[]> {
  const words = new Map<string, string[]>();
  for (const line of answer.lines.slice(1)) {
    const [keyword = "", ...rest] = line.trim().split(/\s+/);
    words.set(
      keyword.toUpperCase(),
      rest.map((word) => word.toUpperCase()),
    );
  }
  return words;
}

export interface SmtpDeps {
  sockets: MailSockets;
  credentials: Credentials;
}

/** Connects, upgrades to TLS and logs in; the session comes back only with an "ok". */
export async function openSmtp(deps: SmtpDeps): Promise<{ outcome: LoginOutcome; session: SmtpSession | null }> {
  const username = deps.credentials.username.trim();
  if (!username) return { outcome: { kind: "missing-credentials" }, session: null };
  const trace = createLoginTrace();
  let step: LoginStep = "start";
  let passwordSent = false;
  let channel: SmtpChannel | null = null;
  const stop = async (outcome: LoginOutcome) => {
    if (channel) await closeSmtp(channel);
    return { outcome, session: null };
  };
  const unavailable = (status: number | null, error: UniErrorKind | null) =>
    stop({ kind: "unavailable", passwordSent, step, status, error, trace: trace.toString() });
  const unclear = (detail: string) =>
    stop({ kind: "unclear", passwordSent, step, trace: `${trace.toString()} [${detail}]` });
  /** A reply that isn't the expected one: 4xx is an outage, anything else unknown. */
  const unexpected = (reply: SmtpReply, detail: string) =>
    reply.code >= 400 && reply.code < 500 ? unavailable(reply.code, null) : unclear(detail);
  const say = async (line: string, kind: string): Promise<Answer> => {
    if (!channel) throw new MailClosedError();
    const answer = await exchange(channel, line, MAIL_LIMITS.readTimeoutMs);
    trace.add(step, answer.code, kind);
    return answer;
  };

  try {
    const socket = await deps.sockets.open("smtp");
    channel = { socket, reader: createByteReader(socket, MAIL_LIMITS.responseMaxBytes) };
    const greeting = await readReply(channel.reader, MAIL_LIMITS.readTimeoutMs);
    trace.add(step, greeting.code, "greeting");
    if (greeting.code !== 220) return await unexpected(greeting, "greeting");
    const first = await say(`EHLO ${EHLO_NAME}`, "ehlo");
    if (first.code !== 250) return await unexpected(first, "ehlo");
    if (!extensionsOf(first).has("STARTTLS")) return await unclear("no-starttls");
    const starttls = await say("STARTTLS", "starttls");
    if (starttls.code !== 220) return await unexpected(starttls, "starttls");
    if (channel.reader.buffered() > 0) return await unclear("bytes-before-tls");
    await socket.startTls();
    channel = { socket, reader: createByteReader(socket, MAIL_LIMITS.responseMaxBytes) };
    const second = await say(`EHLO ${EHLO_NAME}`, "ehlo-tls");
    if (second.code !== 250) return await unexpected(second, "ehlo-tls");
    const extensions = extensionsOf(second);
    if (!(extensions.get("AUTH") ?? []).includes("PLAIN")) return await unclear("no-auth-plain");
    const size = Number((extensions.get("SIZE") ?? [])[0]);
    const sizeLimit = Number.isInteger(size) && size > 0 ? size : null;

    const password = await deps.credentials.readPassword();
    if (!password) return await stop({ kind: "missing-credentials" });
    step = "password";
    passwordSent = true;
    const auth = await say(`AUTH PLAIN ${base64Encode(utf8Encode(`\u0000${username}\u0000${password}`))}`, "auth");
    if (auth.code === 235)
      return {
        outcome: { kind: "ok", passwordSent },
        session: { ...channel, extensions: new Set(extensions.keys()), sizeLimit },
      };
    if (auth.code === 535 && (auth.enhanced === "5.7.8" || /authentication fail/i.test(auth.lines.join(" "))))
      return await stop({ kind: "rejected" });
    if (auth.code === 334) {
      // The server ignored the initial response and asks for it: cancel, never answer.
      await channel.socket.write(byteStringToBytes("*\r\n"));
      return await unclear("auth-334");
    }
    return await unexpected(auth, "auth");
  } catch (error) {
    if (channel) await channel.socket.close().catch(() => undefined);
    if (isUniError(error) || error instanceof MailClosedError) {
      const kind = isUniError(error) ? error.kind : null;
      trace.add(step, 0, kind ?? "closed");
      return {
        outcome: { kind: "unavailable", passwordSent, step, status: null, error: kind, trace: trace.toString() },
        session: null,
      };
    }
    if (error instanceof MailProtocolError) {
      return {
        outcome: { kind: "unclear", passwordSent, step, trace: `${trace.toString()} [${error.signature}]` },
        session: null,
      };
    }
    throw error;
  }
}
