import { describe, expect, it } from "vitest";
import { lruCache } from "./lruCache";

describe("lruCache", () => {
  it("makes a value once and answers it again from the cache", () => {
    const cache = lruCache<string>(3);
    let made = 0;
    const make = (key: string) => (made += 1, key.toUpperCase());
    expect(cache.get("a", make)).toBe("A");
    expect(cache.get("a", make)).toBe("A");
    expect(made).toBe(1);
  });

  it("holds at most its limit, dropping the least recently used", () => {
    const cache = lruCache<number>(2);
    let made = 0;
    const make = () => (made += 1);
    cache.get("a", make);
    cache.get("b", make);
    cache.get("a", make);
    cache.get("c", make);
    expect(cache.size).toBe(2);
    made = 0;
    cache.get("a", make);
    expect(made).toBe(0);
    cache.get("b", make);
    expect(made).toBe(1);
  });
});
