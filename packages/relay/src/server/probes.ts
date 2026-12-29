/**
 * How many credentials this isolate checks in D1 that turn out to be no device's, once the day's unauthenticated requests are past
 * their budget (`admission.ts`). Every such request still reads D1 to find the credential unknown, so a flood of forged credentials
 * on the routes a device's credential carries would burn the relay's rows read without end. Past the budget an isolate checks at
 * most `perMinute` unknown credentials a minute; a credential that passed here before always goes on, so the devices this isolate
 * serves keep syncing, and one it hasn't seen waits a minute at most (`retry-after`).
 */
export const AUTH_PROBES = { perMinute: 60, windowMs: 60_000, known: 10_000 } as const;

export interface AuthProbes {
  /** Whether a request with credential `key` may be checked in D1 now, past the budget. */
  allowed(key: string, now: number): boolean;
  /** What its check found: a device's credential is known from now on, another one is forgotten and counts as a miss of this minute. */
  settled(key: string, authenticated: boolean, now: number): void;
  /** When the current minute of misses ends. */
  windowEnds(): number;
}

export function authProbes(): AuthProbes {
  const known = new Set<string>();
  let windowStart = Number.NEGATIVE_INFINITY;
  let misses = 0;
  const roll = (now: number) => {
    if (now - windowStart < AUTH_PROBES.windowMs && now >= windowStart) return;
    windowStart = now;
    misses = 0;
  };
  return {
    allowed(key, now) {
      if (known.has(key)) return true;
      roll(now);
      return misses < AUTH_PROBES.perMinute;
    },
    settled(key, authenticated, now) {
      if (authenticated) {
        // Bounded: past it, the isolate learns its devices again.
        if (known.size >= AUTH_PROBES.known) known.clear();
        known.add(key);
        return;
      }
      // Removed since, or its space deleted: it no longer goes past the cap below.
      known.delete(key);
      roll(now);
      misses++;
    },
    windowEnds: () => windowStart + AUTH_PROBES.windowMs,
  };
}
