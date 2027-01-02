import { weekday } from "@studium-autopilot/core";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { GestureDetector } from "react-native-gesture-handler";
import { useSharedValue, withSequence, withSpring, withTiming } from "react-native-reanimated";
import { useSnapshotSelector } from "../../../../state/store";
import { useNow } from "../../../model/useNow";
import { weekWords } from "../model/weekWords";
import { Bird } from "../parts/Bird";
import { barPlace, headTop, titleLine } from "../parts/place";
import { fly, flyIn, wait } from "../world/flights";
import { Ground } from "../world/Ground";
import { FIRST } from "../world/rehearsal";
import { before, shotOf, type Place } from "../world/shots";
import { useWorld } from "../world/useWorld";
import { weekStart } from "../world/view";
import { calm } from "./calm";
import { placeOf, type Scene, type SceneInput } from "./scene";
import { useDawn } from "./useDawn";
import { useLook } from "./useLook";
import { useRoads } from "./useRoads";
import { useTravel } from "./useTravel";

/** Every tile has come down by this second of their clock. */
const ALL_DOWN = 9;
/** The road shows once that it can be pushed, unless the student has done something by then. */
const HINTS = 4200;
/** From where on down the first page the finger finds the road. */
const REACH = 0.42;

/**
 * "Vor dir": the semester lies on the ground before the student, and at its end lies Tübingen. One camera from the first picture to
 * the last, never a cut. The page is there long before it, so wherever the student has got to, the road comes to them.
 */
export function useScene(input: SceneInput): Scene {
  const { frame, still, asking, step, reading, away, lift, spoken } = input;
  const calendar = useSnapshotSelector((s) => s.study.calendar);
  const { today } = useNow();
  // On a weekend the coming week lies before the student, from its Monday on.
  const column = weekday(today) > 5 ? 0 : weekday(today) - 1;
  const shot = useCallback(
    (place: Place) => shotOf(place, frame, { today: column, lane: 0, words: 0 }),
    [frame, column],
  );
  const [begins] = useState(() => (still ? shot("start").cam : before(frame, column, weekStart(2, 0, 1))));
  const world = useWorld(begins);
  const look = useLook();
  // The mark flies first: the ground is made under its first wing beat, not before it stands on the screen.
  const [drawn, setDrawn] = useState(false);
  const [begun, setBegun] = useState(false);
  if (!begun && drawn && look.ready) setBegun(true);
  const roads = useRoads({ begun, look, world, still, laying: step === "start" ? "said" : "empty" });
  const dawn = useDawn({ art: roads.first, paints: look.paints, frame, cam: begins, today: column, still });
  /** The road lies there and moves. */
  const [moves, setMoves] = useState(false);
  const past = useSharedValue(0);

  const place = placeOf({ step, reading, away });
  const now = useRef({ place, shot, lift: dawn.lift });
  useEffect(() => {
    now.current = { place, shot, lift: dawn.lift };
  });
  const { ready } = dawn;
  useEffect(() => {
    if (!ready) return;
    let left = false;
    // Once the ground was drawn under its picture: that takes a moment in which nothing could move.
    if (now.current.place === "start" && !still) world.act.value = FIRST;
    void calm(600).then(() => {
      if (left) return;
      const here = now.current;
      const opens = here.place === "start" && !still;
      if (opens) flyIn(world, here.shot("start"));
      else {
        // The student was faster than the ground: it lies where their page needs it, and nothing flies in any more.
        world.act.value = 0;
        if (here.place) fly(world, here.shot(here.place), true);
        world.open.value = 1;
        world.boxes.value = ALL_DOWN;
      }
      here.lift(opens || here.place === "start");
      setMoves(true);
    });
    return () => void (left = true);
  }, [ready, still, world]);

  // From page to page, and once more where an iPad was turned round or the text made larger.
  const last = useRef({ place, frame });
  useEffect(() => {
    const was = last.current;
    last.current = { place, frame };
    if (!moves || place === null || (was.place === place && was.frame === frame)) return;
    world.ahead.value = withSpring(0, { mass: 1, stiffness: 80, damping: 18 });
    fly(world, shot(place), still || was.place === place);
  }, [moves, place, frame, shot, still, world]);
  useEffect(() => {
    // At the sign-in the road goes up with the keyboard, and while the university answers a wave runs over it.
    const gives = place === "login" || place === "away";
    world.gives.value = place === "reading" ? withTiming(0, { duration: 320 }) : gives ? 1 : 0;
    if (!still) wait(world, place === "reading");
  }, [place, still, world]);

  const touched = useRef(false);
  const opening = moves && asking && step === "start";
  useEffect(() => {
    if (!opening || still) return;
    const id = setTimeout(() => {
      if (touched.current) return;
      touched.current = true;
      world.ahead.value = withSequence(
        withTiming(1.5, { duration: 460 }),
        withSpring(0, { mass: 1, stiffness: 60, damping: 11 }),
      );
    }, HINTS);
    return () => clearTimeout(id);
  }, [opening, still, world]);

  const pan = useTravel(world, roads.week, still);
  const weeks = useMemo(
    () => (roads.road ? weekWords(roads.road.weeks, calendar, today) : null),
    [roads.road, calendar, today],
  );
  return {
    view: (
      <>
        {dawn.ready ? (
          <Ground
            world={world}
            paints={look.paints()}
            width={frame.width}
            height={frame.height}
            under={frame.names - 14}
            foot={barPlace(frame).bottom + 128}
            lift={lift}
            words={headTop(frame) + titleLine(frame) + 8}
          />
        ) : null}
        {dawn.picture}
        <Bird
          frame={frame}
          world={world}
          away={past}
          lift={lift}
          errand={place === "reading" ? "town" : step === "semester" || step === "programme" ? "past" : "ahead"}
          words={spoken}
          roofs={look.roofs}
          hidden={asking && frame.large}
          still={still}
          flies={dawn.stands || moves}
          onDrawn={() => setDrawn(true)}
        />
      </>
    ),
    hand:
      opening && weeks ? (
        <GestureDetector gesture={pan}>
          <View
            style={[styles.reach, { top: frame.height * REACH }]}
            onTouchStart={() => (touched.current = true)}
            accessible
            accessibilityLabel={`Dein Semester als Weg: ${weeks.get(0) ?? ""}`}
            accessibilityHint="Ziehen bewegt dich durch das Semester."
          />
        </GestureDetector>
      ) : null,
    travelled: weeks && { ahead: world.ahead, week: roads.week, weeks },
  };
}

const styles = StyleSheet.create({ reach: { position: "absolute", left: 0, right: 0, bottom: 0 } });
