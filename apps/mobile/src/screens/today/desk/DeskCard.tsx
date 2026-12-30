import { isOtherProgramme } from "@studium-autopilot/core";
import { useIsFocused } from "expo-router/react-navigation";
import { useMemo } from "react";
import Svg, { Path } from "react-native-svg";
import { openPage } from "../../../runtime/navigation";
import { shallowEqual, useSnapshotSelector } from "../../../state/store";
import { RIVER, useReduceMotion } from "../../../ui";
import { asksForStand } from "../../learning/planSetupModel";
import { useModuleColour } from "../../model/modules";
import { useNow } from "../../model/useNow";
import { PictureCard, type Size } from "../scene/PictureCard";
import { useSky } from "../scene/useSky";
import { useMissingData } from "../useDataState";
import { booksOf, deskView } from "./deskModel";
import { DeskScene } from "./DeskScene";

const NO_BOOKS = { today: [], done: [] };

/**
 * Heute's Lernen: a desk at the window with a book for each of today's rows and the cards that are due. What is ticked goes to
 * the bottom of the pile; once all is done the student leans back, and with nothing planned a cat has the desk. What is overdue
 * is the Lernplan's to say. A programme the app doesn't have yet has the cards alone.
 */
export function DeskCard({ first }: { first: Size }) {
  const { learning, plan, study } = useSnapshotSelector(
    (s) => ({ learning: s.learning, plan: s.plan, study: s.study }),
    shallowEqual,
  );
  const missing = useMissingData();
  const colourOf = useModuleColour();
  const { ms } = useNow();
  const sky = useSky(ms);
  const focused = useIsFocused();
  const still = useReduceMotion();
  const cardsOnly = isOtherProgramme(study.profile);
  const cards = learning.due.new + learning.due.review + learning.due.learning;
  const asks = asksForStand(plan, missing.central);
  const view = deskView({ plan, cards, unloaded: missing.central, asks, cardsOnly });
  const books = useMemo(
    () => booksOf(cardsOnly ? NO_BOOKS : plan, study.catalog, colourOf),
    [cardsOnly, plan, study.catalog, colourOf],
  );
  return (
    <PictureCard
      first={first}
      title={view.title}
      inWords={view.inWords}
      lines={[
        ...(view.line === null ? [] : [{ text: view.line }]),
        ...(view.cardsLine === null ? [] : [{ text: view.cardsLine, mark: () => <CardMark /> }]),
      ]}
      ink={sky.light.ink}
      label={view.label}
      onPress={() => openPage(cardsOnly ? "/karteikarten" : "/lernplan")}
      picture={(size) => (
        <DeskScene
          {...size}
          sky={sky}
          books={books}
          cards={cards > 0}
          idle={view.idle}
          working={view.working}
          moving={focused && !still}
        />
      )}
    />
  );
}

/** The desk's card, small, as the hill's flag stands before the Zielnote. */
function CardMark() {
  return (
    <Svg width={13} height={11} viewBox="0 0 13 11">
      <Path d="M0.5 0.5H12.5V10.5H0.5Z" fill={RIVER.flagEdge} stroke={RIVER.stoneDark} strokeWidth={0.7} />
      <Path d="M2 3H11" stroke={RIVER.exam} strokeWidth={1} />
      <Path d="M2 5.4H11M2 7.6H11" stroke={RIVER.shutters[2]} strokeWidth={0.6} />
    </Svg>
  );
}
