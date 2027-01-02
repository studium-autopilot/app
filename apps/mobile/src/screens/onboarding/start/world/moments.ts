import type { Change } from "./art";
import type { RoadBox } from "./roadModel";

/** When something happens to a tile, in seconds after the new road is there. */
export type Moment = (box: RoadBox, week: number, change: Change) => number;

/**
 * How a road comes down on the one before it, said in words instead of as a function: in the Windows app the road is made by a
 * worker, which a function can't be sent to.
 */
export type When =
  | { kind: "sweep" | "answer" | "late" }
  /**
   * `news`: the tile that turns before the camera. `gone`: the seconds that have passed when the week is laid once more, before
   * anything of that has turned over.
   */
  | { kind: "completing"; news: string | null; gone: number };

/** The second at which what is news turns over before the camera. */
export const NEWS = 3;

/** A little uneven, as things are set down. */
const uneven = (box: RoadBox) => (box.y * 7) % 10;

export function momentOf(when: When): Moment {
  switch (when.kind) {
    // From left to right over the week and from the student's feet to the horizon.
    case "sweep":
      return (box, week) => week * 0.07 + box.x / 1000 + uneven(box) / 120;
    // The answer runs down the road from the town to the student's feet, as the mark flies.
    case "answer":
      return (box, week) => Math.max(0, 2 - week) * 0.2 + box.x / 900 + uneven(box) / 160;
    // What the university only said while the week stood there: it turns over at once, before the week sets off for Heute.
    case "late":
      return (box) => 0.08 + box.x / 900;
    case "completing":
      return completing(when.news, when.gone);
  }
}

/**
 * The finished week: what isn't the student's goes, the lectures come, then what is smaller, and at last what is off this time:
 * the one before the camera at `NEWS`, the others after it.
 */
const completing =
  (news: string | null, gone: number): Moment =>
  (box, week, change) => {
    if (change === "news")
      return (news !== null && box.of.includes(news) ? NEWS : NEWS + 0.4 + week * 0.3 + box.x / 420) - gone;
    const place = week * 0.1 + box.x / 620 - gone;
    return Math.max(0.05, (change !== "come" ? 0.15 : box.look === "lecture" ? 0.45 : 1.05) + place);
  };
