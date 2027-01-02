import type { ComponentRef } from "react";
import type { View } from "react-native";
import { afterEach, describe, expect, it, vi } from "vitest";
import { landingRef, landingSpots } from "./landing";

type Shown = ComponentRef<typeof View>;
const at = (ys: readonly number[]) => {
  let look = 0;
  const measureInWindow = (tell: (x: number, y: number, width: number, height: number) => void) =>
    tell(16, ys[Math.min(look++, ys.length - 1)] ?? 0, 300, 200);
  return { measureInWindow } as unknown as Shown;
};

describe("where Heute's parts stand", () => {
  afterEach(() => {
    landingRef("grid")(null);
    landingRef("week")(null);
  });

  it("waits until a part stands still", async () => {
    landingRef("grid")(at([500, 440, 420]));
    expect(await landingSpots(["grid"], 1000)).toEqual({ grid: { x: 16, y: 420, width: 300, height: 200 } });
  });

  it("leaves out what isn't there, and waits no longer than it may", async () => {
    vi.useFakeTimers();
    landingRef("week")(at([300]));
    const asked = landingSpots(["week", "grid"], 200);
    await vi.advanceTimersByTimeAsync(300);
    expect(Object.keys(await asked)).toEqual(["week"]);
    vi.useRealTimers();
  });
});
