import { addDays, type IsoDate } from "@studium-autopilot/core";
import { useId, useMemo } from "react";
import { Animated, StyleSheet, View } from "react-native";
import Svg from "react-native-svg";
import { pile } from "../church/yardShapes";
import { castleHillShapes, castleShapes, castleTreeShapes } from "../front/castleShapes";
import { frontShapes } from "../front/frontShapes";
import { willowShapes } from "../front/willowShapes";
import { churchShapes } from "../church/churchShapes";
import { FallingStones } from "../church/FallingStones";
import type { useNewStones } from "../church/useNewStones";
import type { HillView } from "../hill/hillModel";
import { birdShapes, hillShapes } from "../hill/landShapes";
import { useWalk } from "../hill/useWalk";
import { Walker } from "../hill/Walker";
import { walkShapes } from "../hill/walkShapes";
import { RisingLanterns, Snowfall } from "../river/Air";
import type { Cargo } from "../river/art/Cargo";
import { Flag, Pole, WrittenLantern } from "../river/art/Marks";
import { Clouds, Sky } from "../river/art/Sky";
import { Water } from "../river/art/Water";
import { flagsOf } from "../river/flags";
import type { Frame } from "../river/frame";
import { FlyingCloth, MovingBoat, Ripples } from "../river/Movers";
import type { River } from "../river/riverModel";
import { Layers } from "../scene/Layers";
import { swing, useLoop } from "../scene/useLoop";
import type { SkyNow } from "../scene/useSky";
import { placesIn, placesOfWillows } from "./places";

export interface PanoramaSceneProps {
  river: River;
  frame: Frame;
  sky: SkyNow;
  today: IsoDate;
  /** The week's Monday the student looks at; null, the boat is at today. */
  looked: IsoDate | null;
  /** Today's Lernen. */
  cargo: Cargo;
  /** The semester's modules, as blocks on the quay. */
  waiting: number;
  /** Minutes after midnight, for the church's clock. */
  minute: number;
  stones: ReturnType<typeof useNewStones>;
  /** The way to the Gesamtnote; null where the app knows none of the programme's grades. */
  hill: Pick<HillView, "here" | "goal" | "reached"> | null;
  /** Every exam is written and the lectures are over. */
  done: boolean;
  /** The page is in front: only then something moves. */
  inFront: boolean;
  /** Reduce Motion. */
  still: boolean;
}

/** Where the walker waits while there is no way to walk. */
const NO_WAY = { here: 0, goal: null, reached: false };

/**
 * Tübingen from the Neckar, the one picture on Heute: Lernen in the boat, ECTS as the Stiftskirche, the Gesamtnote as the way up
 * the Österberg and the semester as the river, in the light of this minute. What stands still is drawn once.
 */
export function PanoramaScene(props: PanoramaSceneProps) {
  const { river, frame, sky, today, looked, cargo, waiting, minute, stones, hill, done, inFront, still } = props;
  const { light } = sky;
  const { width, height, s, lane } = frame;
  const moving = inFront && !still;
  const shown = looked === null ? today : addDays(looked, 3);
  const week = river.weeks.findLast(({ monday }) => monday <= shown) ?? river.weeks[0];
  // The land has today's season; the boat may be in another.
  const month = Number(today.slice(5, 7));
  const pause = week?.kind === "break";
  const cold = (week?.month ?? 1) >= 11 || (week?.month ?? 1) <= 3;
  const snowing = pause && ((week?.month ?? 1) === 12 || (week?.month ?? 1) <= 2);
  const places = useMemo(() => placesIn(frame), [frame]);
  const way = hill ?? NO_WAY;
  const { from, onArrived } = useWalk(way.here, inFront, still);
  const land = useMemo(
    () => [
      ...castleHillShapes(places.castle, light, month),
      ...castleShapes(places.castle, light, month),
      ...castleTreeShapes(places.castle, light, month),
      ...hillShapes(places.hill, light, month),
    ],
    [places, light, month],
  );
  const path = useMemo(
    () =>
      hill
        ? walkShapes(places.hill, light, {
            here: from,
            goal: hill.goal,
            reached: hill.reached && from === hill.here,
            month,
          })
        : [],
    [places, light, hill, from, month],
  );
  const birds = useMemo(() => birdShapes(places.hill, light), [places, light]);
  // The last house may reach past its end, so its drawing is as wide as the picture.
  const frontFrame = useMemo(() => ({ ...places.front, width }), [places, width]);
  // The willows hang over the wall to the water.
  const bankFrame = useMemo(() => ({ ...places.front, width, height }), [places, width, height]);
  const front = useMemo(
    () => [...frontShapes(places.front, light, month, places.church), ...pile(places.yard, light, waiting)],
    [places, light, month, waiting],
  );
  const willows = useMemo(
    () => placesOfWillows(s > 1).flatMap((spot, i) => willowShapes(bankFrame, light, month, `willow${i}`, spot)),
    [bankFrame, light, month, s],
  );
  const { shown: laid, falling, onLanded } = stones;
  const built = useMemo(
    () => churchShapes(places.church, light, { laid, minute, month }),
    [places, light, laid, minute, month],
  );
  // What moves on the hill stands still in the water: nobody sees it there.
  const mirrored = useMemo(
    () => [...land, ...path, ...built, ...front, ...willows],
    [land, path, built, front, willows],
  );
  const drift = useLoop(90_000, moving);
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const flags = flagsOf(river, frame, week?.monday ?? shown);
  const flying = flags.find((flag) => flag.next);
  const size = { width, height };
  return (
    <View style={[size, styles.scene]}>
      <Svg {...size} style={StyleSheet.absoluteFill}>
        <Sky id={id} frame={frame} light={light} sun={sky.sun} moon={sky.moon} />
      </Svg>
      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateX: swing(drift, -8 * s, 14 * s) }] }]}>
        <Svg {...size}>
          <Clouds frame={frame} light={light} />
        </Svg>
      </Animated.View>
      <Layers frame={places.hill} shapes={birds} moving={moving} />
      <Layers frame={places.hill} shapes={land} moving={moving} />
      <Layers frame={places.hill} shapes={path} moving={moving} />
      <Layers frame={places.church} shapes={built} moving={moving} />
      {hill ? (
        <Walker
          key={`${from}/${hill.here}`}
          frame={places.hill}
          light={light}
          month={month}
          from={from}
          to={hill.here}
          reached={hill.reached}
          walking={inFront}
          onArrived={onArrived}
        />
      ) : null}
      {falling.length ? (
        <FallingStones
          key={`${laid}+${falling.length}`}
          frame={places.church}
          light={light}
          stones={falling}
          onLanded={onLanded}
        />
      ) : null}
      <Layers frame={frontFrame} shapes={front} moving={false} />
      <Svg {...size} style={StyleSheet.absoluteFill}>
        <Water id={id} frame={frame} light={light} month={month} shapes={mirrored} />
      </Svg>
      <Layers frame={bankFrame} shapes={willows} moving={false} />
      <Ripples frame={frame} light={light} moving={moving} />
      <Svg {...size} style={StyleSheet.absoluteFill}>
        {/* Two exams of one day share their lantern. */}
        {[...new Set(river.written)].map((date) => (
          <WrittenLantern key={date} x={frame.x(date)} y={lane - 7 * s} s={s} light={light} />
        ))}
        {flags.map(({ id: key, next, kind, x, y, k, rise }) =>
          next ? (
            <Pole key={key} x={x} y={y} k={k} s={s} light={light} />
          ) : (
            <Flag key={key} kind={kind} x={x} y={y} k={k} rise={rise} s={s} light={light} />
          ),
        )}
      </Svg>
      {flying ? <FlyingCloth frame={frame} kind={flying.kind} x={flying.x} y={flying.y} moving={moving} /> : null}
      <MovingBoat
        frame={frame}
        light={light}
        x={frame.x(shown)}
        cargo={cargo}
        moving={moving}
        moored={pause}
        cold={cold}
        snowed={snowing}
        glide={!still}
      />
      {snowing ? <Snowfall frame={frame} moving={moving} /> : null}
      {done ? <RisingLanterns frame={frame} moving={moving} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({ scene: { overflow: "hidden", pointerEvents: "none" } });
