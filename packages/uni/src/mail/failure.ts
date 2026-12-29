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

/** The failure an error stands for; anything else is a bug and is thrown on. */
export function failureOf(error: unknown): MailFailure {
  if (error instanceof MailProtocolError) return { kind: "unknown", signature: error.signature };
  if (error instanceof MailClosedError) return { kind: "unavailable", error: null };
  if (isUniError(error)) return { kind: "unavailable", error: error.kind };
  throw error;
}
