import { expect, it } from "vitest";
import { tickDetail } from "./eventTick";

it("says that a ticked date reminds no more, on every device that reminds", () => {
  const tick = { done: true, ticks: [], clears: [] };
  for (const device of ["iPhone", "iPad", "Android", "PC"] as const)
    expect(tickDetail(tick, device)).toContain("Erinnerungen");
});
