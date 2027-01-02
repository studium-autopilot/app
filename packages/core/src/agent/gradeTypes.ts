/** The grade as the student's AI connector gets it (`AgentProgress.grade`): the total, what makes it up, and the Zielnote. */
import type { PartRole } from "../study/rules/types";

export type AgentOutlook = "none" | "needs" | "safe" | "unreachable" | "reached" | "missed";

/**
 * Every value here is a German grade; one in juristischen Punkten goes to a `points` field (docs/connector.md), which
 * older apps leave out and older servers don't read, so neither shows Punkte as a German grade.
 */
export interface AgentGrade {
  current: number | null;
  /** `points`: the mean of a group graded in Punkten, where `mean` is null. Empty on `mixedScales` so no cross-scale weight leaks. */
  groups: readonly { weight: number; ects: number; mean: number | null; points?: number }[];
  target?: number;
  /** What the grades still to come need for the target (`targetOutlook`). */
  outlook: AgentOutlook;
  needs?: number;
  /**
   * The degree's parts the app has no catalog for yet (`Composition.missing`), once each: `current`, `outlook` and `needs` are
   * the other parts' alone. Absent when none, and from older apps.
   */
  partsMissing?: readonly PartRole[];
  /** A catalog on Punkte alone: its Gesamtnote, Zielnote and outlook in Punkten (`current` null, outlook `none` above). */
  points?: { current: number | null; target?: number; outlook: AgentOutlook; needs?: number };
  /** A degree whose parts grade on different scales: it has no Gesamtnote (`OverallGrade.mixedScales`). */
  mixedScales?: true;
  /** The ordinance leaves open how `current` is formed, so the certificate's may differ (`OverallGrade.unconfirmed`). */
  unconfirmed?: true;
  /**
   * A composed degree's parts: each part's Fachnote on its own scale, a German grade as `grade`, one in Punkten as `points`.
   * `weight` is its share of the Gesamtnote; absent with `mixedScales` (without a Gesamtnote there is nothing to weigh them in,
   * and a weight invites an average) and from older apps.
   */
  parts?: readonly {
    name: string;
    grade?: number;
    points?: number;
    weight?: number;
    ects: number;
    unconfirmed?: true;
  }[];
}
