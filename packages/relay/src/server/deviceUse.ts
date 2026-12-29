/**
 * Each device's counts in this isolate (design §3a): its requests and D1 rows read of the UTC day that its row doesn't hold yet.
 * They go into the row only where the row is written anyway, with the PUT's claim and the last-seen day, plus once when the device
 * reaches its cap, so every isolate refuses it from then on; a device this isolate refused is refused before D1 until 00:00 UTC.
 * An isolate evicted before that loses what it held: a device's count is low by at most what its other isolates held.
 */
import type { DeviceCounts, RequestUsage } from "./deps";

/** The devices held at once; past it, the longest held go first (their counts are lost, so their device counts low). */
const MAX_DEVICES = 10_000;

export interface DeviceUse {
  /** A request's view: the device it authenticates as, once it does, and whether its space is of class `open`. */
  forRequest(day: string, openPaused: boolean): { usage: RequestUsage; device(): string | null; open(): boolean };
  /** The request's rows read, added to its device. */
  addRowsRead(key: string, day: string, rows: number): void;
  /** The cap this isolate refuses `key` (`<space>.<slot>`) for before D1 now, or null. */
  refused(key: string, now: number): { error: string; until: number } | null;
}

export const deviceKey = (space: string, slot: string): string => `${space}.${slot}`;

export function deviceUse(): DeviceUse {
  const pending = new Map<string, DeviceCounts>();
  const capped = new Map<string, { error: string; until: number }>();
  const of = (key: string, day: string): DeviceCounts => {
    const held = pending.get(key);
    if (held && held.day === day) return held;
    if (held) pending.delete(key);
    const fresh = { day, requests: 0, rowsRead: 0 };
    if (pending.size >= MAX_DEVICES) {
      const oldest = pending.keys().next();
      if (!oldest.done) pending.delete(oldest.value);
    }
    pending.set(key, fresh);
    return fresh;
  };
  return {
    forRequest(day, openPaused) {
      let device: string | null = null;
      let open = false;
      const usage: RequestUsage = {
        openPaused,
        open: () => void (open = true),
        authenticated(space, slot) {
          device = deviceKey(space, slot);
          const counts = of(device, day);
          counts.requests++;
          return { ...counts };
        },
        pending: (space, slot) => ({ ...of(deviceKey(space, slot), day) }),
        written(space, slot, counts) {
          const held = of(deviceKey(space, slot), counts.day);
          held.requests = Math.max(0, held.requests - counts.requests);
          held.rowsRead = Math.max(0, held.rowsRead - counts.rowsRead);
        },
        capped(space, slot, until, error) {
          if (capped.size >= MAX_DEVICES) capped.clear();
          capped.set(deviceKey(space, slot), { error, until });
        },
      };
      return { usage, device: () => device, open: () => open };
    },
    addRowsRead(key, day, rows) {
      of(key, day).rowsRead += rows;
    },
    refused(key, now) {
      const cap = capped.get(key);
      if (cap === undefined) return null;
      if (cap.until > now) return cap;
      capped.delete(key);
      return null;
    },
  };
}
