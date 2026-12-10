/**
 * The learning log's clock per device: the hybrid logical clock of `time/hybridClock.ts` for event times, plus the device's
 * sequence number for event ids (`eventId`).
 */
import { nextStamp, observeStamp } from "../time/hybridClock";
import { eventId, eventTag, type EventBody, type EventHeader } from "./events";

export interface DeviceClock {
  device: string;
  nextSeq: number;
  lastT: number;
}

export function createClock(device: string): DeviceClock {
  return { device, nextSeq: 0, lastT: 0 };
}

/** Takes merged or stored events into account (own events also advance the sequence number). */
export function observeEvents(clock: DeviceClock, events: readonly EventHeader[], now: number): DeviceClock {
  let { nextSeq, lastT } = clock;
  for (const event of events) {
    if (event.device === clock.device) {
      nextSeq = Math.max(nextSeq, event.seq + 1);
      lastT = Math.max(lastT, event.t);
    } else lastT = observeStamp(lastT, event.t, now);
  }
  return { device: clock.device, nextSeq, lastT };
}

/** A new event of this device, stamped with id (its tag drawn from `random`), sequence number and time. */
export function stampEvent<B extends EventBody>(
  clock: DeviceClock,
  now: number,
  body: B,
  random: () => number,
): { clock: DeviceClock; event: EventHeader & B } {
  const t = nextStamp(clock.lastT, now);
  const seq = clock.nextSeq;
  const event = { ...body, id: eventId(clock.device, seq, eventTag(random)), device: clock.device, seq, t };
  return { clock: { device: clock.device, nextSeq: seq + 1, lastT: t }, event };
}
