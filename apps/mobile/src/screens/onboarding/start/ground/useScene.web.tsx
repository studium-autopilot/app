import { useEffect, useState } from "react";
import { useSharedValue } from "react-native-reanimated";
import { Bird } from "../parts/Bird";
import { ProgrammeList } from "../pages/ProgrammeList";
import { fly } from "../world/flights";
import { townHigh } from "../world/scenery";
import { shotOf } from "../world/shots";
import { useWorld } from "../world/useWorld";
import { OwnWeek } from "./OwnWeek";
import { placeOf, type Scene, type SceneInput } from "./scene";
import { Stills } from "./Stills";

/** The pictures are a Wednesday's: the road lies in the middle. */
const MIDDLE = 2;

/**
 * The Windows app and a browser show pictures of the road. Drawn live it held the page up there: a start one sees once is not worth
 * a slower button. Only the mark moves, by the same camera as on the phones.
 */
export function useScene({ frame, still, step, reading, lift, spoken, list, own, foot }: SceneInput): Scene {
  // One picture for the sign-in, whether the university can be reached or not: the mark flies over that one.
  const place = placeOf({ step, reading, away: false });
  const [begins] = useState(() => shotOf("start", frame, { today: MIDDLE, lane: 0, words: 0 }).cam);
  const world = useWorld(begins);
  const past = useSharedValue(0);
  useEffect(() => {
    if (place) fly(world, shotOf(place, frame, { today: MIDDLE, lane: 0, words: 0 }), still);
  }, [place, frame, still, world]);
  return {
    view: (
      <>
        <Stills of={step === "start" || step === "login" ? step : null} />
        <Bird
          frame={frame}
          world={world}
          away={past}
          lift={lift}
          errand={reading ? "town" : step === "start" || step === "login" ? "ahead" : "past"}
          words={spoken}
          roofs={townHigh(frame) * 0.66}
          hidden={frame.large}
          still={still}
          flies
          onDrawn={() => undefined}
        />
      </>
    ),
    hand: null,
    rows: (
      <>
        <ProgrammeList list={list} frame={frame} still={still} />
        <OwnWeek own={own} frame={frame} still={still} foot={foot} />
      </>
    ),
    travelled: null,
  };
}
