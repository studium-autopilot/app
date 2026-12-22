/**
 * Nothing a mail server sends back may hand the renderer the stored password (AGENTS.md › Promises): a server that echoes the login
 * line in its answer to it. From the login until that answer, every occurrence of the password and of the PLAIN credential the
 * gate wrote is overwritten with `*` of the same length before the bytes reach the renderer, so IMAP's literal counts still fit.
 * A chunk that ends in the first bytes of one of them keeps those bytes back until the next chunk shows whether it goes on. After
 * the answer the scrubber is disarmed: masking for longer would tell the renderer which of its own guesses (in a mail it appends
 * and fetches back) is the password.
 */

const MASK = 0x2a;

export interface Scrubber {
  /** From now on these byte strings never pass. The scrubber takes the buffers over and wipes them when disarmed. */
  arm(secrets: readonly Uint8Array[]): void;
  /** What of the chunk the renderer may read now. */
  pass(chunk: Uint8Array): Uint8Array;
  /** At the end of the stream: what was kept back, masked. */
  flush(): Uint8Array;
  /** Nothing is masked from now on and the secrets are wiped; returns what was kept back, masked. */
  disarm(): Uint8Array;
  /** Bytes are kept back now. */
  holding(): boolean;
}

function mask(buffer: Buffer, secret: Buffer): void {
  for (let at = buffer.indexOf(secret); at >= 0; at = buffer.indexOf(secret, at + secret.length))
    buffer.fill(MASK, at, at + secret.length);
}

/** The length of the longest end of `buffer` that is the start of a secret (shorter than the secret). */
function partialEnd(buffer: Buffer, secrets: readonly Buffer[]): number {
  let longest = 0;
  for (const secret of secrets) {
    for (let length = Math.min(secret.length - 1, buffer.length); length > longest; length--) {
      if (buffer.subarray(buffer.length - length).equals(secret.subarray(0, length))) {
        longest = length;
        break;
      }
    }
  }
  return longest;
}

export function createScrubber(): Scrubber {
  let secrets: Buffer[] = [];
  let held = Buffer.alloc(0);
  const flush = (): Uint8Array => {
    const rest = held;
    held = Buffer.alloc(0);
    // A start of a secret at the very end: never handed over, whatever it was.
    return new Uint8Array(rest.fill(MASK));
  };
  return {
    arm(next) {
      // Views on the caller's buffers, not copies, so `disarm` wipes the only ones.
      secrets = next
        .filter((secret) => secret.length > 0)
        .map((secret) => Buffer.from(secret.buffer, secret.byteOffset, secret.byteLength));
    },
    pass(chunk) {
      if (secrets.length === 0) return chunk;
      const buffer = Buffer.concat([held, chunk]);
      for (const secret of secrets) mask(buffer, secret);
      const keep = partialEnd(buffer, secrets);
      held = Buffer.from(buffer.subarray(buffer.length - keep));
      return new Uint8Array(buffer.subarray(0, buffer.length - keep));
    },
    flush,
    disarm() {
      const rest = flush();
      for (const secret of secrets) secret.fill(0);
      secrets = [];
      return rest;
    },
    holding: () => held.length > 0,
  };
}
