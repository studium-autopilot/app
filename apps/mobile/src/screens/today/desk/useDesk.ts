import { useMemo } from "react";
import { shallowEqual, useSnapshotSelector } from "../../../state/store";
import { asksForStand } from "../../learning/planSetupModel";
import { useModuleColour } from "../../model/modules";
import { useMissingData } from "../useDataState";
import { booksOf, cargoOf, deskView } from "./deskModel";

const NO_BOOKS = { today: [], done: [] };

/**
 * Lernen on Heute: its number, and what the boat carries: a book for each of today's rows, or the cards that are due. What is overdue is the Lernplan's to say.
 * `cardsOnly`: a programme the app doesn't have yet has the cards alone.
 */
export function useDesk(cardsOnly: boolean) {
  const { learning, plan } = useSnapshotSelector((s) => ({ learning: s.learning, plan: s.plan }), shallowEqual);
  const missing = useMissingData();
  const colourOf = useModuleColour();
  const cards = learning.due.new + learning.due.review + learning.due.learning;
  const asks = asksForStand(plan, missing.central);
  const view = deskView({ plan, cards, unloaded: missing.central, asks, cardsOnly });
  const cargo = useMemo(
    () => cargoOf(booksOf(cardsOnly ? NO_BOOKS : plan, colourOf), cards > 0),
    [cardsOnly, plan, colourOf, cards],
  );
  return { view, cargo };
}
