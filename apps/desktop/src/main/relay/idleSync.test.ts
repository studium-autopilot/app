import { describe, expect, it } from "vitest";
import { AWAY_MS, CHECK_MS, FOCUS_EVERY_MS, RETURN_EVERY_MS, idleSync } from "./idleSync";

const MIN = 60_000;

/** The check over a PC whose idle time and focus the test sets, its clock moved by hand, every sync request recorded. */
function pc() {
  const state = { now: 1_000_000, idleMs: 0, focused: true };
  const requests: number[] = [];
  let tick: (() => void) | null = null;
  const sync = idleSync({
    idleSeconds: () => Math.floor(state.idleMs / 1000),
    now: () => state.now,
    focused: () => state.focused,
    request: () => void requests.push(state.now),
    setInterval: (run, ms) => {
      expect(ms).toBe(CHECK_MS);
      tick = run;
      return 1;
    },
    clearInterval: () => (tick = null),
  });
  /** `ms` pass; the student is away (no input) or at the PC. */
  const pass = (ms: number, away: boolean) => {
    for (let at = 0; at < ms; at += CHECK_MS) {
      state.now += CHECK_MS;
      state.idleMs = away ? state.idleMs + CHECK_MS : 0;
      tick?.();
    }
  };
  return { state, requests, sync, pass, ticking: () => tick !== null };
}

describe("the return-after-idle sync", () => {
  it("asks nothing by itself: an hour away, or an hour at the PC, asks for no sync", () => {
    const away = pc();
    away.pass(60 * MIN, true);
    const working = pc();
    working.pass(60 * MIN, false);
    expect([away.requests, working.requests]).toEqual([[], []]);
  });

  it("asks once when input returns after at least 5 minutes away, not after a shorter pause", () => {
    expect(AWAY_MS).toBe(5 * MIN);
    const short = pc();
    short.pass(4 * MIN, true);
    short.pass(MIN, false);
    expect(short.requests).toEqual([]);
    const back = pc();
    back.pass(6 * MIN, true);
    back.pass(10 * MIN, false);
    expect(back.requests).toHaveLength(1);
  });

  it("asks at most once in 5 minutes, and not for a window in the background (it asks when that gets the focus)", () => {
    expect(RETURN_EVERY_MS).toBe(5 * MIN);
    const often = pc();
    often.pass(5 * MIN, true);
    often.pass(CHECK_MS, false);
    // Locked and unlocked a minute later: a return again, too soon.
    often.pass(MIN, false);
    often.sync.away();
    often.pass(CHECK_MS, false);
    expect(often.requests).toHaveLength(1);
    often.pass(4 * MIN, false);
    often.sync.away();
    often.pass(CHECK_MS, false);
    expect(often.requests).toHaveLength(2);
    const hidden = pc();
    hidden.state.focused = false;
    hidden.pass(6 * MIN, true);
    hidden.pass(MIN, false);
    expect(hidden.requests).toEqual([]);
  });

  it("counts waking from sleep and unlocking as being away", () => {
    const woke = pc();
    woke.sync.away();
    woke.pass(CHECK_MS, false);
    expect(woke.requests).toHaveLength(1);
  });

  it("asks when the window gets the focus, at most once in 5 minutes", () => {
    const focus = pc();
    focus.sync.focus();
    // A student switching windows every minute for 4 minutes: no further ask.
    for (let minute = 1; minute < 5; minute++) {
      focus.state.now += MIN;
      focus.sync.focus();
    }
    expect(focus.requests).toHaveLength(1);
    focus.state.now += MIN;
    focus.sync.focus();
    expect(focus.requests).toHaveLength(2);
  });

  it("asks for at most 288 syncs a day by the focus however often it comes, where once a minute asked for 1,440", () => {
    const focus = pc();
    for (let at = 0; at < 24 * 60; at++) {
      focus.state.now += MIN;
      focus.sync.focus();
    }
    expect(FOCUS_EVERY_MS).toBe(5 * MIN);
    expect(focus.requests).toHaveLength(288);
  });

  it("stops its timer", () => {
    const stopped = pc();
    stopped.sync.stop();
    expect(stopped.ticking()).toBe(false);
  });
});
