/** What the Lernoptionen's values mean, under their rows. */
import { plural } from "../../ui/text";

/**
 * "Immer „Gut“: nach 2 und 7 Tagen wieder, dann gelernt": the days between a card's reviews (`goodPath`), so the target says what
 * it costs. A card known at once has no review in between.
 */
export function pathText(gaps: readonly number[]): string {
  const last = gaps[gaps.length - 1];
  if (last === undefined) return "Immer „Gut“: gleich gelernt";
  const before = gaps.slice(0, -1).join(", ");
  return `Immer „Gut“: nach ${before ? `${before} und ` : ""}${last} ${plural(last, "Tag", "Tagen")} wieder, dann gelernt`;
}

/** Said where a module's limit can't be reached because the one for all modules is lower. */
export function overTotal(perModule: number, total: number): string | undefined {
  return perModule > total ? `Höchstens ${total}, so viele sind es insgesamt` : undefined;
}
