import type { CheckOverview, DeckStage } from "@studium-autopilot/core";
import { count, joinParts } from "../../ui/format";

/**
 * The line under Abfragen on Karteikarten: "120 Karten gelernt · 15 wackelig" (below 90 % recall: worth a check), "… · heute
 * alle abgefragt" once a check has asked every one today. Empty without learnt cards.
 */
export function checkLine(check: CheckOverview): string {
  if (!check.learnt) return "";
  const rest = !check.open ? "heute alle abgefragt" : check.shaky ? `${check.shaky} wackelig` : null;
  return joinParts(`${count(check.learnt, "Karte", "Karten")} gelernt`, rest);
}

/** The button that starts a check: it names what it asks, since "Abfragen" alone beside Lernen said nothing of the learnt cards. */
export const CHECK_LABEL = "Gelerntes abfragen";

/** Under the button and its counts: what a check does, so the student needn't try it to find out. */
export const CHECK_EXPLAINED = "Prüft, ob du sie noch weißt. Vergessene kommen zurück zu Lernen.";

/** A deck's way to learnt as a row's word: "gelernt", or "12 von 40 gelernt" while it is learnt in part. */
export function stageText(stage: DeckStage, learnt: number, cards: number): string | null {
  if (stage === "learnt") return "gelernt";
  return stage === "learning" && learnt ? `${learnt} von ${cards} gelernt` : null;
}
