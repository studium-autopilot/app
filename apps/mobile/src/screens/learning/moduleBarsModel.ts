import type { IsoDate } from "@studium-autopilot/core";
import type { PlanChapter } from "../../services/planView";
import { chapterCounts, understoodOf } from "./planChartModel";

/**
 * A module's bar at the top of Lernplan: how many chapters are understood, in any order, and how many the plan wanted understood
 * by today (`target`). A chapter is due on its week's Sunday, so it counts from the Monday after: the same line the plan's
 * "überfällig" draws, and the cells left of the target that aren't understood are the overdue ones where the list is in due order.
 */
export interface ModuleBar {
  understood: number;
  total: number;
  target: number;
  weekly: boolean;
}

export function moduleBar(chapters: readonly PlanChapter[], today: IsoDate): ModuleBar {
  const { understood, total, weekly } = chapterCounts(chapters);
  return { understood, total, target: chapters.filter((c) => c.due < today).length, weekly };
}

/** The bar's words for VoiceOver: "4 von 12 Kapiteln verstanden, laut Plan 6". */
export function moduleBarLabel(bar: ModuleBar): string {
  return `${understoodOf(bar)}, laut Plan ${bar.target}`;
}
