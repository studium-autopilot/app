/**
 * Proof of work, the `open` gate's proof (docs/relay.md › Creating a space): what a device without an attestation spends to create
 * a sync space or link an assistant. It proves nothing about the device, only that it spent time, so the gate that takes it keeps
 * its own small pool; the server checks it with nine SHA-256 of a few bytes.
 *
 * Over the gate's client data (the challenge and the hash of T or U, as for an attestation) the seed is
 * SHA-256(`studium-autopilot open work v1\n` ‖ client data). Part i of `parts` is solved by a nonce n (0 ≤ n < 2^32) when
 * SHA-256(seed ‖ i ‖ n), i one byte and n four bytes big-endian, starts with `bits` zero bits. Several parts, not one harder one,
 * so the time varies less: the slowest phone's wait matters more than the mean. The server names `bits` and `parts` in the
 * challenge's answer (`terms`), so they change with a switch, never with a build.
 */
/** SHA-256 and UTF-8, all the work needs: a device's platform or the server's. */
export interface WorkHashing {
  crypto: { sha256(data: Uint8Array): Promise<Uint8Array> };
  utf8Encode(text: string): Uint8Array;
}

/** The proof's kind, as a device sends it and both gates name it. */
export const OPEN_KIND = "open";

/** A proof's terms as a challenge's answer carries them under `work`. */
export interface WorkTerms {
  bits: number;
  parts: number;
}

/** The terms a server may set: anything else in a challenge's answer is refused by the device, and in a switch by the Worker. */
export const WORK_LIMITS = { bits: { min: 1, max: 30 }, parts: { min: 1, max: 16 } } as const;

/**
 * The work's expected tries, `parts × 2^bits`, a switch may ask (docs/relay.md › Creating a space › `open`). At most 2^19, twice
 * `15x8`: an old phone (about 13,000 tries a second, Hermes does 60,000 on a server core) needs 40 s on average, and even one
 * part's 99th percentile, 4.6 times its mean, stays inside the challenge's 5 minutes; past it a phone would do all the work and
 * meet `challenge_expired`. At least 2^14, a sixteenth of `15x8`, 20 ms of Node at 784,000 to 860,000 tries a second: below it
 * the work is free, so such a switch is a slip (`5` for `15`). A device refuses terms past the maximum too.
 */
export const WORK_TRIES = { min: 2 ** 14, max: 2 ** 19 } as const;

export const expectedTries = (terms: WorkTerms): number => terms.parts * 2 ** terms.bits;

const SEED_LABEL = "studium-autopilot open work v1\n";
const NONCES = 2 ** 32;

/** `value` as terms, when within `WORK_LIMITS` and asking at most `WORK_TRIES.max`; else null. */
export function workTermsOf(value: unknown): WorkTerms | null {
  const { bits, parts } = (typeof value === "object" && value !== null ? value : {}) as Record<string, unknown>;
  const within = (n: unknown, limits: { min: number; max: number }) =>
    Number.isInteger(n) && (n as number) >= limits.min && (n as number) <= limits.max;
  if (!within(bits, WORK_LIMITS.bits) || !within(parts, WORK_LIMITS.parts)) return null;
  const terms = { bits: bits as number, parts: parts as number };
  return expectedTries(terms) <= WORK_TRIES.max ? terms : null;
}

export const workSeed = (platform: WorkHashing, clientData: string): Promise<Uint8Array> =>
  platform.crypto.sha256(platform.utf8Encode(`${SEED_LABEL}${clientData}`));

/** What part `part` hashes with `nonce`: the seed, the part and the nonce, 37 bytes. */
export function workMessage(seed: Uint8Array, part: number, nonce: number): Uint8Array {
  const message = new Uint8Array(37);
  message.set(seed);
  message[32] = part;
  new DataView(message.buffer).setUint32(33, nonce);
  return message;
}

/** Whether `hash` starts with `bits` zero bits. */
export function leadingZeros(hash: Uint8Array, bits: number): boolean {
  for (let at = 0; at < bits; at += 8) {
    const left = Math.min(8, bits - at);
    if ((hash[at / 8] ?? 0) >> (8 - left) !== 0) return false;
  }
  return true;
}

/** The nonces of a proof as sent: one integer in [0, 2^32) per part; null for anything else. */
export function noncesOf(value: unknown, parts: number): number[] | null {
  if (!Array.isArray(value) || value.length !== parts) return null;
  return value.every((n) => Number.isInteger(n) && n >= 0 && n < NONCES) ? (value as number[]) : null;
}

/** Whether `nonces` solve every part over `clientData` under `terms`, checked with the platform's own SHA-256. */
export async function workDone(
  platform: WorkHashing,
  clientData: string,
  terms: WorkTerms,
  nonces: readonly number[],
): Promise<boolean> {
  const seed = await workSeed(platform, clientData);
  const hashes = await Promise.all(nonces.map((nonce, part) => platform.crypto.sha256(workMessage(seed, part, nonce))));
  return hashes.length === terms.parts && hashes.every((hash) => leadingZeros(hash, terms.bits));
}

// SHA-256 of one 37-byte message, in plain JavaScript: the device tries millions, and a call into the platform's SHA-256 per try
// (a bridge on React Native) would cost more than the hash. Only the first word of the result is needed for up to 32 bits.
const K = Uint32Array.of(
  0x428a2f98,
  0x71374491,
  0xb5c0fbcf,
  0xe9b5dba5,
  0x3956c25b,
  0x59f111f1,
  0x923f82a4,
  0xab1c5ed5,
  0xd807aa98,
  0x12835b01,
  0x243185be,
  0x550c7dc3,
  0x72be5d74,
  0x80deb1fe,
  0x9bdc06a7,
  0xc19bf174,
  0xe49b69c1,
  0xefbe4786,
  0x0fc19dc6,
  0x240ca1cc,
  0x2de92c6f,
  0x4a7484aa,
  0x5cb0a9dc,
  0x76f988da,
  0x983e5152,
  0xa831c66d,
  0xb00327c8,
  0xbf597fc7,
  0xc6e00bf3,
  0xd5a79147,
  0x06ca6351,
  0x14292967,
  0x27b70a85,
  0x2e1b2138,
  0x4d2c6dfc,
  0x53380d13,
  0x650a7354,
  0x766a0abb,
  0x81c2c92e,
  0x92722c85,
  0xa2bfe8a1,
  0xa81a664b,
  0xc24b8b70,
  0xc76c51a3,
  0xd192e819,
  0xd6990624,
  0xf40e3585,
  0x106aa070,
  0x19a4c116,
  0x1e376c08,
  0x2748774c,
  0x34b0bcb5,
  0x391c0cb3,
  0x4ed8aa4a,
  0x5b9cca4f,
  0x682e6ff3,
  0x748f82ee,
  0x78a5636f,
  0x84c87814,
  0x8cc70208,
  0x90befffa,
  0xa4506ceb,
  0xbef9a3f7,
  0xc67178f2,
);
const H = Uint32Array.of(
  0x6a09e667,
  0xbb67ae85,
  0x3c6ef372,
  0xa54ff53a,
  0x510e527f,
  0x9b05688c,
  0x1f83d9ab,
  0x5be0cd19,
);

/** The state after SHA-256's rounds `from` to `to` (exclusive) over the schedule `w`, from the state `s`, written into `s`. */
function rounds(s: Uint32Array, w: Uint32Array, from: number, to: number): void {
  let [a, b, c, d, e, f, g, h] = [s[0]!, s[1]!, s[2]!, s[3]!, s[4]!, s[5]!, s[6]!, s[7]!];
  for (let i = from; i < to; i++) {
    const t1 =
      (h +
        (((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7))) +
        ((e & f) ^ (~e & g)) +
        K[i]! +
        w[i]!) |
      0;
    const t2 =
      ((((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10))) +
        ((a & b) ^ (a & c) ^ (b & c))) |
      0;
    h = g;
    g = f;
    f = e;
    e = (d + t1) | 0;
    d = c;
    c = b;
    b = a;
    a = (t1 + t2) | 0;
  }
  s.set([a, b, c, d, e, f, g, h]);
}

/**
 * A search over the nonces of one part: the message's first eight words (the seed) and the rounds over them are the same for every
 * nonce, so they run once; each try runs the other 56 rounds.
 */
function partSearch(seed: Uint8Array, part: number) {
  const w = new Uint32Array(64);
  for (let i = 0; i < 8; i++)
    w[i] = ((seed[4 * i]! << 24) | (seed[4 * i + 1]! << 16) | (seed[4 * i + 2]! << 8) | seed[4 * i + 3]!) >>> 0;
  w[15] = 37 * 8;
  const start = H.slice();
  rounds(start, w, 0, 8);
  const s = new Uint32Array(8);
  /** The first 32 bits of SHA-256(seed ‖ part ‖ nonce). */
  return (nonce: number): number => {
    w[8] = (part << 24) | (nonce >>> 8);
    w[9] = ((nonce & 0xff) << 24) | 0x800000;
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15]!;
      const b = w[i - 2]!;
      const s0 = ((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3);
      const s1 = ((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10);
      w[i] = w[i - 16]! + s0 + w[i - 7]! + s1;
    }
    s.set(start);
    rounds(s, w, 8, 64);
    return (H[0]! + s[0]!) >>> 0;
  };
}

/** Tries between two pauses: about 0.2 s of an old phone's JavaScript, so its screen stays responsive. */
export const WORK_SLICE = 4_096;

/**
 * Solves every part over `clientData` under `terms`. `pause` runs between slices of `WORK_SLICE` tries, so a device's screen or
 * main process goes on answering (a timer on the app's thread, `setImmediate` in Node). Null only when a part has no nonce, which
 * at these terms doesn't happen.
 */
export async function solveWork(
  platform: WorkHashing,
  clientData: string,
  terms: WorkTerms,
  pause: () => Promise<void>,
): Promise<number[] | null> {
  const seed = await workSeed(platform, clientData);
  const shift = 32 - terms.bits;
  const nonces: number[] = [];
  for (let part = 0; part < terms.parts; part++) {
    const first = partSearch(seed, part);
    let found = -1;
    for (let nonce = 0; nonce < NONCES && found < 0; nonce++) {
      if (first(nonce) >>> shift === 0) found = nonce;
      else if (nonce % WORK_SLICE === WORK_SLICE - 1) await pause();
    }
    if (found < 0) return null;
    nonces.push(found);
  }
  return nonces;
}
