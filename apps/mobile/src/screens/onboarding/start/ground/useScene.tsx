import { weekday } from "@studium-autopilot/core";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { GestureDetector } from "react-native-gesture-handler";
import { withSequence, withSpring, withTiming } from "react-native-reanimated";
import { useSnapshotSelector } from "../../../../state/store";
import { useNow } from "../../../model/useNow";
import { useScreenReader } from "../../useScreenReader";
import type { Own } from "../model/useOwn";
import { weekWords } from "../model/weekWords";
import { Bird } from "../parts/Bird";
import { ProgrammeList } from "../pages/ProgrammeList";
import { barPlace, headTop, titleLine } from "../parts/place";
import { Show } from "../parts/Show";
import { fly, flyIn, wait } from "../world/flights";
import { Ground } from "../world/Ground";
import { FIRST } from "../world/rehearsal";
import { before, shotOf, type Place, type Step } from "../world/shots";
import { useWorld } from "../world/useWorld";
import { weekStart } from "../world/view";
import { warmRest } from "../world/warm";
import { calm } from "./calm";
import { Covers, Greeting } from "./Covers";
import { NamesPage } from "./NamesPage";
import { placeOf, type Scene, type SceneInput } from "./scene";
import { useDawn } from "./useDawn";
import { useEnding } from "./useEnding";
import { useLook } from "./useLook";
import { useNames } from "./useNames";
import { LANE, useRoads } from "./useRoads";
import { useAcross, useAlong } from "./useTravel";

/** Every tile has come down by this second of their clock. */
const ALL_DOWN = 9;
/** The road shows once that it can be pushed, unless the student has done something by then. */
const HINTS = 4200;
/** From where on down the first page the finger finds the road. */
const REACH = 0.42;
/** The week begins this far under the words over it, in points. */
const UNDER = 14;
/** To another semester's road, and from the town back to the student: both are longer ways than from page to page. */
const ASIDE = { mass: 1, stiffness: 46, damping: 12.5 } as const;
const ANSWERED = { mass: 1, stiffness: 44, damping: 13 } as const;

/**
 * "Vor dir": the semester lies on the ground before the student, and at its end lies Tübingen. One camera from the first picture to
 * the last, never a cut. The page is there long before it, so wherever the student has got to, the road comes to them.
 */
export function useScene(input: SceneInput): Scene {
  const {
    frame,
    still,
    asking,
    step,
    reading,
    away,
    lift,
    spoken,
    list,
    own,
    signed,
    foot,
    onStep,
    arriving,
    name,
    onLanded,
  } = input;
  const calendar = useSnapshotSelector((s) => s.study.calendar);
  const { today } = useNow();
  // On a weekend the coming week lies before the student, from its Monday on.
  const column = weekday(today) > 5 ? 0 : weekday(today) - 1;
  const lane = own ? (own.semester - own.first) * LANE : 0;
  const words = foot + UNDER;
  const shot = useCallback(
    (place: Place) => shotOf(place, frame, { today: column, lane, words }),
    [frame, column, lane, words],
  );
  const [begins] = useState(() => (still ? shot("start").cam : before(frame, column, weekStart(2, 0, 1))));
  const world = useWorld(begins);
  const look = useLook();
  // The mark flies first: the ground is made under its first wing beat, not before it stands on the screen.
  const [drawn, setDrawn] = useState(false);
  const [begun, setBegun] = useState(false);
  if (!begun && drawn && look.ready) setBegun(true);
  const roads = useRoads({
    ...{ begun, look, world, still, own, signed, turns: useTurns(step, own) },
    laying: step === "start" ? "said" : "empty",
  });
  /** The road lies there and moves. */
  const [moves, setMoves] = useState(false);

  const place = placeOf({ step, reading, away });
  const listed = place === null;
  // The ground's rows have one size, and only those in sight can be read out: for these students the list is an ordinary page.
  const reads = useScreenReader();
  const plain = frame.large || reads === true;
  const dawn = useDawn({
    ...{ art: roads.first, paints: look.paints, frame, cam: begins, today: column, still },
    hidden: listed,
  });
  const names = useNames({
    ...{ list, world, look, frame, still, lane },
    moves: moves && !plain,
    early: moves && !plain && !still && place === "start",
    onLaid: (first, far) =>
      roads.first ? warmRest(roads.first, look.paints(), frame, column, first, far) : Promise.resolve(),
  });
  const now = useRef({ place, shot, lift: dawn.lift, leave: names.leave });
  useEffect(() => {
    now.current = { place, shot, lift: dawn.lift, leave: names.leave };
  });
  const { ready } = dawn;
  useEffect(() => {
    // Whoever is choosing from a list already has it as an ordinary page: the ground doesn't come under their finger.
    if (!ready || moves || listed) return;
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
  }, [ready, moves, listed, still, world]);

  /** With Reduce Motion the last page fades into Heute as it stands: a cut to the town would show it under that page's words. */
  const fades = still && step === "week";
  // From page to page, and once more where an iPad was turned round or the text made larger.
  const last = useRef({ place, frame, lane, words });
  useEffect(() => {
    const was = last.current;
    last.current = { place, frame, lane, words };
    if (!moves || place === null || fades) return;
    const stays = was.place === place && was.frame === frame;
    if (stays && was.lane === lane && (was.words === words || place !== "semester")) return;
    world.ahead.value = withSpring(0, { mass: 1, stiffness: 80, damping: 18 });
    if (was.place === null) now.current.leave(shot(place));
    else {
      const how = was.lane !== lane ? ASIDE : was.place === "reading" ? ANSWERED : undefined;
      fly(world, shot(place), still || was.frame !== frame, how);
    }
  }, [moves, place, frame, lane, words, shot, still, fades, world]);
  useEffect(() => {
    // At the sign-in the road goes up with the keyboard, and while the university answers a wave runs over it.
    const gives = place === "login" || place === "away";
    world.gives.value = place === "reading" ? withTiming(0, { duration: 320 }) : gives ? 1 : 0;
    if (!still) wait(world, place === "reading");
  }, [place, still, world]);

  const ending = useEnding({
    ...{ on: arriving, still, moves, frame, world, look, roads, own, lane, column, signed, onLanded },
  });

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

  const along = useAlong(world, roads.week, still);
  const across = useAcross(world, onStep);
  const between = moves && asking && step === "semester" && own !== null;
  const weeks = useMemo(
    () => (roads.road ? weekWords(roads.road.weeks, calendar, today) : null),
    [roads.road, calendar, today],
  );
  return {
    view: (
      <Covers ending={ending}>
        {dawn.ready ? (
          <Show on={!(listed && plain)} atOnce early still style={StyleSheet.absoluteFill}>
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
          </Show>
        ) : null}
        {dawn.picture}
        <Bird
          frame={frame}
          world={world}
          away={ending.away}
          lift={lift}
          errand={place === "reading" ? "town" : listed || place === "semester" ? "past" : "ahead"}
          words={spoken}
          roofs={look.roofs}
          hidden={asking && frame.large}
          still={still}
          flies={dawn.stands || moves}
          onDrawn={() => setDrawn(true)}
        />
      </Covers>
    ),
    hand:
      opening && weeks ? (
        <GestureDetector gesture={along}>
          <View
            style={[styles.reach, { top: frame.height * REACH }]}
            onTouchStart={() => (touched.current = true)}
            accessible
            accessibilityLabel={`Dein Semester als Weg: ${weeks.get(0) ?? ""}`}
            accessibilityHint="Ziehen bewegt dich durch das Semester."
          />
        </GestureDetector>
      ) : between ? (
        <GestureDetector gesture={across}>
          <View style={[styles.reach, { top: words }]} />
        </GestureDetector>
      ) : arriving ? (
        <Pressable accessible={false} onPress={ending.skip} style={StyleSheet.absoluteFill} />
      ) : null,
    rows: (
      <>
        <NamesPage still={still} frame={frame} world={world} names={names} list={list} />
        {moves && !plain ? null : <ProgrammeList list={list} frame={frame} still={still} />}
        {arriving && moves && !still ? <Greeting ending={ending} frame={frame} name={name} /> : null}
      </>
    ),
    travelled: weeks && { ahead: world.ahead, week: roads.week, weeks },
    said: ending.said,
  };
}

/** How long the tiles wait for the camera: coming from a list it has the longest way, and to the side still some. */
function useTurns(step: Step, own: Own | null): number {
  const semester = own?.semester ?? null;
  const [was, setWas] = useState({ step, semester, turns: 60 });
  if (was.step === step && was.semester === semester) return was.turns;
  const turns =
    was.step === "programme" && step === "semester"
      ? 560
      : was.step === "login"
        ? 120
        : was.semester === null
          ? 60
          : 300;
  setWas({ step, semester, turns });
  return turns;
}

const styles = StyleSheet.create({ reach: { position: "absolute", left: 0, right: 0, bottom: 0 } });
