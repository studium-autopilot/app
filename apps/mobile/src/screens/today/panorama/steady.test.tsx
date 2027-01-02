import type { IsoDate } from "@studium-autopilot/core";
import { useState } from "react";
import { expect, it, vi } from "vitest";
import { renderUi } from "../../../ui/testing/renderUi";

vi.mock("react-native", async () => (await import("../../../ui/testing/rnMocks")).rnMocks.reactNative);

import { frameFor } from "../river/frame";
import { lightAt } from "../scene/light";
import { placesIn } from "./places";
import { useFrame, useWay } from "./steady";

const light = lightAt({ altitude: 40, rising: true });
const places = placesIn(frameFor(357, { start: "2026-10-12" as IsoDate, days: 175 }, 80));

/** What `hook` gives in a first render and in a second one, each with its own `given(run)`. */
function twice<G, T>(given: (run: number) => G, hook: (value: G) => T): [T, T] {
  const got: T[] = [];
  function Twice() {
    const [run, setRun] = useState(0);
    if (run === 0) setRun(1);
    got.push(hook(given(run)));
    return null;
  }
  renderUi(<Twice />);
  return got as [T, T];
}

it("keeps the picture's measures when a refresh brings the same semester in a new object", () => {
  const river = (days: number) => ({ start: "2026-10-12" as IsoDate, days });
  const [before, after] = twice(
    () => river(175),
    (given) => useFrame(357, given, 80),
  );
  expect(after).toBe(before);
  const [winter, summer] = twice(
    (run) => river(175 + run),
    (given) => useFrame(357, given, 80),
  );
  expect(summer).not.toBe(winter);
});

it("draws the way up the hill again only for another grade or goal", () => {
  const way = (goal: (run: number) => number | null) =>
    twice(
      (run) => ({ here: 90, goal: goal(run), reached: false }),
      (hill) => useWay(places.hill, light, 11, hill, 90),
    );
  const [before, after] = way(() => 120);
  expect(before.length).toBeGreaterThan(0);
  expect(after).toBe(before);
  const [near, far] = way((run) => 120 + run);
  expect(far).not.toBe(near);
  expect(
    twice(
      () => null,
      (hill) => useWay(places.hill, light, 11, hill, 90),
    )[0],
  ).toEqual([]);
});
