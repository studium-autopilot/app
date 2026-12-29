import type { IsoDate, OverallGrade } from "@studium-autopilot/core";
import { useIsFocused } from "expo-router/react-navigation";
import { useMemo } from "react";
import Svg, { Path } from "react-native-svg";
import { openPage } from "../../../runtime/navigation";
import { useSnapshotSelector } from "../../../state/store";
import { RIVER, useReduceMotion } from "../../../ui";
import { useNow } from "../../model/useNow";
import { PictureCard, type Size } from "../scene/PictureCard";
import { useSky } from "../scene/useSky";
import { hillView } from "./hillModel";
import { HillScene } from "./HillScene";
import { goalColour } from "./walkShapes";

export interface HillCardProps {
  grade: OverallGrade;
  target: number | null;
  today: IsoDate;
  first: Size;
}

/**
 * Heute's Gesamtnote: a path up the Österberg from the last grade that passes to the best, the student at theirs and a flag at the
 * Zielnote, the same flag that stands before its line. No grade looks worse than another: every place has the sun and the view.
 */
export function HillCard({ grade, target, today, first }: HillCardProps) {
  const scale = useSnapshotSelector((s) => s.study.catalog.grades);
  const { ms } = useNow();
  const sky = useSky(ms);
  const focused = useIsFocused();
  const still = useReduceMotion();
  const view = useMemo(() => hillView(grade, target, scale), [grade, target, scale]);
  return (
    <PictureCard
      first={first}
      title={view.title}
      inWords={view.inWords}
      lines={[
        ...view.lines.map((text) => ({ text })),
        ...(view.goalLine === null ? [] : [{ text: view.goalLine, mark: (ink: string) => <GoalFlag ink={ink} /> }]),
      ]}
      ink={sky.light.ink}
      label={view.label}
      onPress={() => openPage("/studium")}
      picture={(size) => (
        <HillScene {...size} sky={sky} month={Number(today.slice(5, 7))} view={view} inFront={focused} still={still} />
      )}
    />
  );
}

/** The hill's flag, small, as the river's dates stand behind theirs. */
function GoalFlag({ ink }: { ink: string }) {
  return (
    <Svg width={12} height={14} viewBox="-1 -1 12.5 15">
      <Path d="M0 0V13" stroke={ink} strokeWidth={1.4} strokeLinecap="round" />
      <Path d="M0.6 0.4H10.8V7H0.6Z" fill={goalColour} stroke={RIVER.flagEdge} strokeWidth={0.8} />
    </Svg>
  );
}
