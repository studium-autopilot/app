import type { EctsSummary, IsoDate } from "@studium-autopilot/core";
import { useIsFocused } from "expo-router/react-navigation";
import { useMemo } from "react";
import { openPage } from "../../../runtime/navigation";
import { useSnapshotSelector } from "../../../state/store";
import { decimal, ects as ectsText, orientationLine, useReduceMotion } from "../../../ui";
import { useNow } from "../../model/useNow";
import { PictureCard, type Size } from "../scene/PictureCard";
import { useSky } from "../scene/useSky";
import { ChurchScene } from "./ChurchScene";
import { laidStones } from "./stones";
import { useNewStones } from "./useNewStones";
import { waitingModules } from "./waiting";

/**
 * Heute's ECTS: the Stiftskirche, one stone for every credit (`stones.ts`). What is still to come stands in the air as the
 * master builder's drawing, the semester's modules wait beside it as hewn blocks, and new credits fall into place.
 */
export function ChurchCard({ ects, today, first }: { ects: EctsSummary; today: IsoDate; first: Size }) {
  const study = useSnapshotSelector((s) => s.study);
  const { ms, now } = useNow();
  const sky = useSky(ms);
  const focused = useIsFocused();
  const still = useReduceMotion();
  const waiting = useMemo(() => waitingModules(study, today), [study, today]);
  const { shown, falling, onLanded } = useNewStones(laidStones(ects.earned, ects.total, ects.complete), focused, still);
  const state = ects.complete ? "alles geschafft" : ects.orientation ? orientationLine(ects.orientation) : null;
  return (
    <PictureCard
      first={first}
      title={ectsText(ects.earned)}
      lines={[{ text: `von ${decimal(ects.total)}` }, ...(state ? [{ text: state }] : [])]}
      ink={sky.light.ink}
      onPress={() => openPage("/studium")}
      picture={(size) => (
        <ChurchScene
          {...size}
          sky={sky}
          laid={shown}
          waiting={waiting}
          minute={now.minute}
          falling={falling}
          onLanded={onLanded}
          moving={focused && !still}
        />
      )}
    />
  );
}
