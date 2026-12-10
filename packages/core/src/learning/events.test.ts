/**
 * Another device's event as read (`decodeEvent`): its time is bounded by `MAX_EVENT_TIME`, whose month still has a file name, so an
 * event of a wrong clock can't leave a month no file holds and stop sync on every device.
 */
import { describe, expect, it } from "vitest";
import { eventFileName, eventMonth, monthOfEventFile } from "../sync/eventFile";
import { decodeEvent, eventId, MAX_EVENT_TIME } from "./events";

const rating = (t: number) => ({ id: eventId("dPad", 3, "a1b2c3d4"), device: "dPad", seq: 3, t, kind: "rate", cardId: "c1", rating: 3, durationMs: 1_000 });

describe("an event's time", () => {
  it("is taken up to MAX_EVENT_TIME, whose month has a file", () => {
    expect(decodeEvent(rating(MAX_EVENT_TIME))).toMatchObject({ ok: true, event: { t: MAX_EVENT_TIME } });
    expect(monthOfEventFile(eventFileName(eventMonth(MAX_EVENT_TIME)))).toBe("9999-12");
  });

  it("past MAX_EVENT_TIME is refused, as any other wrong shape", () => {
    expect(decodeEvent(rating(MAX_EVENT_TIME + 1))).toEqual({ ok: false, reason: "shape" });
    expect(decodeEvent(rating(Number.MAX_SAFE_INTEGER))).toEqual({ ok: false, reason: "shape" });
    // Far past it, there is no month at all: what sync would have stopped at.
    expect(() => eventMonth(Number.MAX_SAFE_INTEGER)).toThrow();
  });
});
