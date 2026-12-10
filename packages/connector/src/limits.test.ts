import { describe, expect, it } from "vitest";
import { clientKey, createLimiter } from "./limits";

describe("clientKey", () => {
  it("keeps an IPv4 address and reduces IPv6 to its /64 in every spelling", () => {
    expect(clientKey("198.51.100.7")).toBe("198.51.100.7");
    expect(clientKey("2001:db8:1:2::1")).toBe("2001:db8:1:2::/64");
    expect(clientKey("2001:DB8:1:2:ffff:ffff:ffff:ffff")).toBe("2001:db8:1:2::/64");
    expect(clientKey("2001:0db8:0001:0002:0:0:0:9")).toBe("2001:db8:1:2::/64");
    expect(clientKey("2001:db8::1")).toBe("2001:db8:0:0::/64");
    expect(clientKey("fe80::1%eth0")).toBe("fe80:0:0:0::/64");
    expect(clientKey("::")).toBe("0:0:0:0::/64");
  });

  it("counts an IPv4-mapped address as its IPv4 address", () => {
    expect(clientKey("::ffff:198.51.100.7")).toBe("198.51.100.7");
    expect(clientKey("::ffff:c633:6407")).toBe("198.51.100.7");
  });

  it("keeps what it can't read as one key of its own", () => {
    expect(clientKey(undefined)).toBe("unknown");
    expect(clientKey("1::2::3")).toBe("1::2::3");
    expect(clientKey("2001:db8:1:2:3:4:5:6:7")).toBe("2001:db8:1:2:3:4:5:6:7");
    expect(clientKey("::ffff:300.1.1.1")).toBe("::ffff:300.1.1.1");
  });
});

describe("createLimiter", () => {
  it("refuses past the window's maximum and says when to come back", () => {
    const limiter = createLimiter([{ windowMs: 60_000, max: 2 }]);
    expect(limiter.take("a", 0)).toEqual({ ok: true });
    expect(limiter.take("a", 1_000)).toEqual({ ok: true });
    expect(limiter.take("a", 2_000)).toEqual({ ok: false, retryAfter: 58 });
    expect(limiter.take("b", 2_000)).toEqual({ ok: true });
    expect(limiter.take("a", 60_001)).toEqual({ ok: true });
  });

  it("weighs the last window by what the sliding window still covers of it", () => {
    const limiter = createLimiter([{ windowMs: 60_000, max: 10 }]);
    for (let at = 50_000; at < 60_000; at += 1_000) expect(limiter.take("a", at)).toEqual({ ok: true });
    // 15 s into the next window, three quarters of the last one's 10 still count: 7.5, so three more (at 7.5, 8.5 and 9.5).
    const takes = Array.from({ length: 4 }, () => limiter.take("a", 75_000));
    expect(takes.map((take) => take.ok)).toEqual([true, true, true, false]);
    // Two windows on, nothing counts.
    expect(limiter.take("a", 180_000)).toEqual({ ok: true });
  });

  it("counts a day's 5,000 per grant and says when the next is taken, with several limits on one key", () => {
    const limiter = createLimiter([{ windowMs: 300_000, max: 300 }, { windowMs: 86_400_000, max: 5_000 }]);
    for (let at = 0; at < 5_000; at++) expect(limiter.take("a", at * 1_001).ok).toBe(true);
    expect(limiter.take("a", 5_000 * 1_001)).toEqual({ ok: false, retryAfter: 81_395 });
    // The five minutes' limit refuses on its own, and says its own wait.
    expect(limiter.take("b", 0).ok).toBe(true);
    for (let i = 1; i < 300; i++) limiter.take("b", i);
    expect(limiter.take("b", 300)).toEqual({ ok: false, retryAfter: 300 });
  });
});
