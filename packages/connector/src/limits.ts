/**
 * Request limits kept in the isolate's memory: per grant on `/mcp`, per client address (an IPv6 /64 counts as one) on the
 * endpoints anyone may call to create rows (`/v1/link`, `/register`). Approximate on purpose: Cloudflare runs many isolates, and
 * each counts alone; they stop one runaway client or script from using up the free plan's daily requests and writes, not a
 * determined attacker (docs/connector.md › Limits). The map is bounded: when full, the oldest key goes and starts again at zero.
 * Each limit counts a key in two fixed windows, this one and the last, the last weighted by how much of it the sliding window
 * still covers (a sliding-window counter): a few numbers per key and limit, and a take costs the same at 5,000 a day as at 2.
 */
export interface Limit {
  windowMs: number;
  max: number;
}

export type Take = { ok: true } | { ok: false; retryAfter: number };

export interface Limiter {
  take(key: string, now: number): Take;
}

/** An IPv6 address as its eight groups, or null when it isn't one. A trailing dotted IPv4 part counts as the last two groups. */
function ipv6Groups(address: string): number[] | null {
  let text = address.toLowerCase().replace(/%.*$/, "");
  const dotted = /(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(text);
  if (dotted) {
    const bytes = dotted.slice(1).map(Number) as [number, number, number, number];
    if (bytes.some((byte) => byte > 255)) return null;
    text = `${text.slice(0, dotted.index)}${((bytes[0] << 8) | bytes[1]).toString(16)}:${((bytes[2] << 8) | bytes[3]).toString(16)}`;
  }
  const halves = text.split("::");
  if (halves.length > 2) return null;
  const groups = (part: string) =>
    part === "" ? [] : part.split(":").map((group) => (/^[0-9a-f]{1,4}$/.test(group) ? parseInt(group, 16) : NaN));
  const head = groups(halves[0] ?? "");
  const tail = halves.length === 2 ? groups(halves[1] ?? "") : [];
  const missing = 8 - head.length - tail.length;
  if ([...head, ...tail].some(Number.isNaN) || (halves.length === 2 ? missing < 1 : missing !== 0)) return null;
  return [...head, ...new Array<number>(halves.length === 2 ? missing : 0).fill(0), ...tail];
}

/**
 * Whom a per-address limit counts: an IPv4 address as it is, an IPv6 address by its /64. A home line or a phone gets a whole /64
 * and may pick any address in it (RFC 4941, RFC 8981), so counting whole IPv6 addresses would let one client count as billions.
 * An IPv4-mapped IPv6 address counts as its IPv4 address.
 */
export function clientKey(address: string | undefined): string {
  if (!address) return "unknown";
  if (!address.includes(":")) return address;
  const groups = ipv6Groups(address);
  if (groups === null) return address.toLowerCase();
  const [g0, g1, g2, g3, g4, g5, g6 = 0, g7 = 0] = groups;
  if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0xffff)
    return `${g6 >> 8}.${g6 & 255}.${g7 >> 8}.${g7 & 255}`;
  return `${groups
    .slice(0, 4)
    .map((group) => group.toString(16))
    .join(":")}::/64`;
}

/** One limit's count of a key: the fixed window `start` began, its takes, and the window's before it. */
interface Count {
  start: number;
  current: number;
  previous: number;
}

/** `count` moved to the window `now` falls in. */
function rolled(count: Count | undefined, limit: Limit, now: number): Count {
  const start = Math.floor(now / limit.windowMs) * limit.windowMs;
  if (count === undefined || start - count.start > limit.windowMs) return { start, current: 0, previous: 0 };
  return start === count.start ? count : { start, current: 0, previous: count.current };
}

/** The takes the sliding window ending at `now` holds: the last window's in the part it still covers, all of this one's. */
const estimate = (count: Count, limit: Limit, now: number) =>
  count.previous * (1 - (now - count.start) / limit.windowMs) + count.current;

/** Seconds until the estimate is under `limit.max` again, with no take meanwhile. */
function waitOf(count: Count, limit: Limit, now: number): number {
  const { start, current, previous } = count;
  const { windowMs: window, max } = limit;
  // While this window's own takes stay under the maximum, the last window's weight falls far enough within it; else in the next.
  const until =
    current < max ? start + window * (1 - (max - current) / previous) : start + window + window * (1 - max / current);
  return Math.max(1, Math.ceil((until - now) / 1000));
}

export function createLimiter(limits: readonly Limit[], maxKeys = 10_000): Limiter {
  const seen = new Map<string, Count[]>();
  return {
    take(key, now) {
      const counts = limits.map((limit, index) => rolled(seen.get(key)?.[index], limit, now));
      for (const [index, limit] of limits.entries()) {
        const count = counts[index] as Count;
        if (estimate(count, limit, now) >= limit.max) return { ok: false, retryAfter: waitOf(count, limit, now) };
      }
      seen.delete(key);
      if (seen.size >= maxKeys) seen.delete(seen.keys().next().value as string);
      seen.set(
        key,
        counts.map((count) => ({ ...count, current: count.current + 1 })),
      );
      return { ok: true };
    },
  };
}
