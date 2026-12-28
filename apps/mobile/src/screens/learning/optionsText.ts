/** What the Lernoptionen's values mean, under their rows. */
import type { LearningSnapshot } from "../../state/learning";
import { count, plural } from "../../ui/text";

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

/** Below so many answers the fit leans on what is usual, so the sheet draws no conclusion from it. */
const TELLING_ANSWERS = 50;

/** That the gaps between a card's days follow the student's own answers, so nobody has to set anything for it. */
export function memoryText({ answers, pace }: Pick<LearningSnapshot["memory"], "answers" | "pace">): string {
  const own = "Die Abstände passen sich von selbst an dein Gedächtnis an";
  if (!answers) return `${own}, sobald du Karten an einem zweiten Tag wiederholst.`;
  const seen = count(answers, "Wiederholung", "Wiederholungen");
  if (answers < TELLING_ANSWERS) return `${own}. Bisher ${plural(answers, "zählt", "zählen")} dafür ${seen}.`;
  const how = {
    sooner: "neue Karten kommen bei dir etwas früher wieder",
    usual: "du behältst neue Karten so lange wie die meisten",
    later: "neue Karten kommen bei dir etwas später wieder",
  }[pace];
  return `${own}. Nach ${seen}: ${how}.`;
}
