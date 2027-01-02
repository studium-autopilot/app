import type { When } from "../world/art";

/** The second at which what is news turns over before the camera. */
export const NEWS = 3;

/**
 * The finished week: what isn't the student's goes, the lectures come, then what is smaller, and at last what is off this time:
 * the one before the camera (`news`) at `NEWS`, the others after it. `gone`: the seconds of it that have passed when the week is
 * laid once more, before anything of that has turned over.
 */
export const completing =
  (news: string | null, gone: number): When =>
  (box, week, change) => {
    if (change === "news")
      return (news !== null && box.of.includes(news) ? NEWS : NEWS + 0.4 + week * 0.3 + box.x / 420) - gone;
    const place = week * 0.1 + box.x / 620 - gone;
    return Math.max(0.05, (change !== "come" ? 0.15 : box.look === "lecture" ? 0.45 : 1.05) + place);
  };

/** What the university only said while the week stood there: it turns over at once, before the week sets off for Heute. */
export const LATE: When = (box) => 0.08 + box.x / 900;
