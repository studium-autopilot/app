/**
 * How protocol trouble becomes a `MailFailure`. An answer the client doesn't know is a `MailProtocolError` with a value-free
 * signature (command and status words, a response code, a count; never text from the server, which can quote a mail or an
 * address). A server that ended the connection ("* BYE", end of stream) and a `UniError` (network, timeout) mean the server is
 * out of reach. Either way the connection it happened on is dropped.
 */
import { isUniError } from "../errors";
import type { MailFailure } from "./types";

export class MailProtocolError extends Error {
  readonly signature: string;

  constructor(signature: string) {
    super(`mail protocol: ${signature}`);
    this.name = "MailProtocolError";
    this.signature = signature;
  }
}

export class MailClosedError extends Error {
  constructor() {
    super("mail connection closed");
    this.name = "MailClosedError";
  }
}

/** The connection ended while the server was carrying out what it had already received. */
export class MailInterruptedError extends Error {
  constructor() {
    super("mail connection interrupted");
    this.name = "MailInterruptedError";
  }
}

/**
 * Waits for the answer to something the server must not get twice by mistake (a move, a mail's last bytes): when the connection
 * ends before the answer, nobody knows whether it was done, which is another thing to tell than an outage before it. What the app
 * itself held back (`blocked-host`, the Windows app's write guard) never reached the server.
 */
export async function orInterrupted<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    const lost = error instanceof MailClosedError || (isUniError(error) && error.kind !== "blocked-host");
    if (lost) throw new MailInterruptedError();
    throw error;
  }
}

/** The failure an error stands for; anything else is a bug and is thrown on. */
export function failureOf(error: unknown): MailFailure {
  if (error instanceof MailProtocolError) return { kind: "unknown", signature: error.signature };
  if (error instanceof MailInterruptedError) return { kind: "interrupted" };
  if (error instanceof MailClosedError) return { kind: "unavailable", error: null };
  if (isUniError(error)) return { kind: "unavailable", error: error.kind };
  throw error;
}
