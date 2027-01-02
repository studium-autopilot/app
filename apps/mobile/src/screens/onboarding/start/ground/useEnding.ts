import * as Haptics from "expo-haptics";
import { useEffect, useRef, useState } from "react";
import { Easing, useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming } from "react-native-reanimated";
import { landingSpots, type Rect } from "../../../../runtime/landing";
import { holdBack } from "../../../../runtime/startGate";
import { useScreenReader } from "../../useScreenReader";
import { useHeute, type Heute } from "../model/useHeute";
import type { News } from "../model/weekFacts";
import type { Own } from "../model/useOwn";
import type { Words } from "../pages/Waiting";
import { clearFor, fly, swoop, wait } from "../world/flights";
import type { Road } from "../world/roadModel";
import { closeShot, landed, shotOf, type Frame } from "../world/shots";
import type { World } from "../world/useWorld";
import { isThisWeek } from "../world/weeks";
import { calm } from "./calm";
import { NEWS } from "../world/moments";
import { clear, pauses, weekSaid } from "./ending";
import { heuteRoad } from "./ownRoad";
import type { Look } from "./useLook";
import type { useRoads } from "./useRoads";

/** The camera's way from the road to straight above this week, in ms. */
const SWOOP = 1250;
/** By then the other weeks are gone: before the greeting stands. */
const GOES = 480;
const LAND = Easing.bezier(0.5, 0, 0.12, 1);
const CLOSER = { mass: 1, stiffness: 44, damping: 13 } as const;
/** How long the finished week stands before the camera goes to what is news in it, or before it tips up. */
const COMES = 1900;
const STANDS = 1200;
/** And where nothing comes into it, before either. */
const SHOWN = 700;
/** How long the news stands before the student. */
const READ = 1700;
/** Heute is made once the camera has come to rest. */
const RESTS = 900;
/** The longest Heute takes to stand, on a slow phone. */
const MADE = 2600;
/** How long this week has to stay the same: after a sign-in the student's own hours follow the published ones. */
const LOOK = 90;
const LONGEST = 12;

interface Input {
  /** The app is set up: Heute may come. */
  on: boolean;
  still: boolean;
  /** The road lies there and moves. */
  moves: boolean;
  frame: Frame;
  world: World;
  look: Look;
  roads: ReturnType<typeof useRoads>;
  own: Own | null;
  lane: number;
  /** Today's column. */
  column: number;
  signed: boolean;
  onLanded: () => void;
}

/**
 * The week is made complete before the student, and then it is Heute. Low over today its tiles come down; the camera goes close to
 * the one thing that is news, and what is off turns over there. While that stands and nothing moves, Heute is made under the road.
 * In one swoop this week comes down on the hours of Heute's own week, and the page around it comes clear. Nothing changes after
 * that. A tap goes straight to the swoop.
 */
export function useEnding(input: Input) {
  const { on, frame } = input;
  const heute = useHeute();
  const reads = useScreenReader();
  const [said, setSaid] = useState<Words | null>(null);
  const [edge, setEdge] = useState(frame.height * 0.5);
  const [spot, setSpot] = useState<Rect | null>(null);
  const [pace] = useState(pauses);
  /** What covers Heute over this week and from there on down, and the road itself. */
  const upper = useSharedValue(1);
  const lower = useSharedValue(1);
  const solid = useSharedValue(1);
  const greets = useSharedValue(0);
  const settled = useSharedValue(0);
  const away = useSharedValue(0);
  const latest = useRef({ ...input, heute, reads });
  useEffect(() => {
    latest.current = { ...input, heute, reads };
  });
  useEffect(() => {
    if (!on) return;
    let live = true;
    const end = (after: number) => setTimeout(() => live && latest.current.onLanded(), after);
    const play = async () => {
      const { still, moves, world, look, roads, lane, signed } = latest.current;
      // A screen reader would be cut off by words that leave on their own: Heute greets by itself.
      if (still || !moves || latest.current.reads) {
        holdBack([]);
        await landingSpots(["greeting"], MADE);
        if (!live) return;
        for (const value of [upper, lower, solid]) clear(value, 0);
        return end(320);
      }
      wait(world, false);
      const { today } = roads.measures;
      const read = () => heuteRoad(latest.current.own, latest.current.heute, roads.measures);
      let road = await settledRoad(read, signed ? 2 : 1);
      if (!live) return;
      let { news } = latest.current.heute.facts;
      const comes = roads.complete(road, news?.of ?? null);
      setSaid(weekSaid(latest.current.heute, signed, isThisWeek(road, today) && holdsHours(road)));
      // By hand nothing comes that isn't there already: Heute is made at once, while the words are read.
      await pace.wait(comes ? COMES : news ? SHOWN : 0);
      if (!live) return;
      // The university may have said more while the tiles came. What is news is chosen now that the camera sets off.
      const now = read();
      const newer = now.key !== road.key;
      if (newer) {
        road = now;
        ({ news } = latest.current.heute.facts);
      }
      const place = pace.skipped() ? null : placeOf(road, news, look.column);
      if (place) {
        setSaid(null);
        fly(world, closeShot(frame, lane, place), false, CLOSER);
        if (news?.of) clearFor(world, { x: lane + place.x, y: place.y });
      }
      if (newer) roads.complete(road, news?.of ?? null, COMES / 1000);
      if (place && news) {
        await pace.wait(NEWS * 1000 - COMES + 200);
        if (!live) return;
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        setSaid({ title: news.title, text: news.text });
      }
      const until = Date.now() + (place ? READ : comes || news ? STANDS : SHOWN + STANDS);
      await pace.wait(RESTS);
      holdBack(["lists"]);
      await landingSpots(["greeting"], MADE);
      // What came in the meantime is on the road before it sets off, not after it has landed.
      const last = read();
      if (last.key !== road.key) {
        road = last;
        roads.complete(road, null, Number.POSITIVE_INFINITY);
        await pace.wait(1000);
      }
      await calm(1800);
      const { greeting, week, grid } = await landingSpots(["greeting", "week", "grid"], 220);
      if (!live) return;
      setSpot(greeting ?? null);
      if (week) setEdge(Math.min(frame.height, week.y - 16));
      await pace.wait(until - Date.now());
      if (!live) return;
      setSaid(null);
      clearFor(world, null);
      world.flags.value = withTiming(0, { duration: 320 });
      // The weeks behind this one would come to lie where Heute's greeting and its picture are.
      world.alone.value = withDelay(80, withTiming(1, { duration: GOES, easing: Easing.inOut(Easing.quad) }));
      away.value = withTiming(1, { duration: 820, easing: Easing.in(Easing.quad) });
      greets.value = withDelay(500, withSpring(1, { mass: 1, stiffness: 150, damping: 22 }));
      // It has landed before Heute's own greeting shows under it.
      settled.value = withDelay(360, withTiming(1, { duration: 640, easing: LAND }));
      const lands = grid && road.dated && isThisWeek(road, today);
      if (lands) {
        const tall = grid.height - 3;
        world.stretch.value = withTiming(tall / (road.depth * look.column), { duration: SWOOP, easing: LAND });
        swoop(world, landed(frame, lane, road.depth, { grid, column: look.column, tall }), SWOOP, LAND);
      } else {
        // No hours to come down on: the camera goes back to the town, which is the first thing on Heute.
        const { column } = latest.current;
        swoop(world, shotOf("reading", frame, { today: column, lane, words: 0 }).cam, SWOOP, LAND);
      }
      if (lands) world.haze.value = withDelay(320, withTiming(0, { duration: 560 }));
      setTimeout(() => live && void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft), SWOOP - 240);
      clear(upper, SWOOP - 320);
      // Where nothing comes down on Heute's hours, the road goes as one picture: its bare keys would lie across the cards.
      clear(lower, lands ? SWOOP - 60 : SWOOP - 320);
      clear(solid, lands ? SWOOP + 40 : SWOOP - 320);
      end(SWOOP + 340);
    };
    void play();
    return () => void (live = false);
    // Once: it plays from its first moment to its end, whatever Heute's data does under it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on]);
  return {
    ...{ said, away, edge, spot, greets, settled, solid, upper },
    skip: pace.skip,
    over: useAnimatedStyle(() => ({ opacity: upper.value })),
    under: useAnimatedStyle(() => ({ opacity: lower.value })),
    ground: useAnimatedStyle(() => ({ opacity: solid.value })),
  };
}

export type Ending = ReturnType<typeof useEnding>;

/** Where on the ground the news lies: its tile's middle, or the foot of the deadline's flag. */
function placeOf(road: Road, news: News | null, column: number): { x: number; y: number } | null {
  const week = road.weeks.find((one) => one.index === 0);
  if (!news || !week) return null;
  const { of } = news;
  if (of === null) {
    const flag = week.flags.find((one) => one.kind === "deadline");
    return flag ? { x: flag.column + 1, y: flag.up * road.depth + 0.4 } : null;
  }
  const box = week.boxes.find((one) => one.of.split("|").includes(of));
  return box ? { x: (box.x + box.width / 2) / column, y: road.depth - (box.y + box.height / 2) / column } : null;
}

/** Whether anything with an hour lies in the week at the student's feet. */
const holdsHours = (road: Road): boolean =>
  road.dated && road.weeks.some((week) => week.index === 0 && week.boxes.some((box) => box.look !== "empty"));

/** This week once nothing changes it any more: Heute taking in new hours while the ground comes down on it would stop it in mid-air. */
async function settledRoad(read: () => Road, looks: number): Promise<Road> {
  let road = read();
  let same = 0;
  for (let i = 0; i < LONGEST && same < looks; i++) {
    await new Promise((resolve) => setTimeout(resolve, LOOK));
    const now = read();
    same = now.key === road.key ? same + 1 : 0;
    road = now;
  }
  return road;
}

export type { Heute };
