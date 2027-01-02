import { useState } from "react";
import { useSharedValue, type SharedValue } from "react-native-reanimated";
import type { RoadArt } from "./art";
import type { Camera } from "./camera";
import type { NameList } from "./names";
import type { Press } from "./view";

/** A road beside the others: the semester it belongs to says how far to the side it lies. */
export interface Lane {
  x: number;
  art: RoadArt;
  /** Its sessions are rising now (`boxes`); a lane seen before stands as it was. */
  fresh: boolean;
  /** It gives way to another at the same place. */
  leaving?: boolean;
}

export const FIELDS = ["tx", "ty", "px", "py", "dist", "pitch", "focal"] as const;

export type CameraValues = Record<keyof Camera, SharedValue<number>>;

export interface World {
  cam: CameraValues;
  open: SharedValue<number>;
  /** Seconds since the sessions began to rise. */
  boxes: SharedValue<number>;
  haze: SharedValue<number>;
  stretch: SharedValue<number>;
  /** How far the lanes marked `leaving` have sunk. */
  sunk: SharedValue<number>;
  /** The finger's own way ahead in time and to the side, on top of the camera's place. */
  ahead: SharedValue<number>;
  aside: SharedValue<number>;
  /** The column the camera is on its way to: what flies along leans into the turn. */
  heading: SharedValue<number>;
  lanes: SharedValue<readonly Lane[]>;
  /** 0: a calendar; 1: the programmes. */
  names: SharedValue<number>;
  list: SharedValue<NameList | null>;
  moved: SharedValue<number>;
  /** How far the finger has pushed the programmes, in units of the ground. */
  roll: SharedValue<number>;
  press: SharedValue<Press | null>;
  down: SharedValue<number>;
  /** 0 while a chosen name flies over the others: they fall silent first. */
  hush: SharedValue<number>;
  lit: SharedValue<number>;
  chosen: SharedValue<number>;
  wave: SharedValue<number>;
  swell: SharedValue<number>;
  /** Which of the coming pictures is being drawn unseen (`rehearse`); 0 for none. */
  act: SharedValue<number>;
  /** How much deeper than its own hours a week still is, on its way from the road before it. */
  deep: SharedValue<number>;
  /** Down to here the page's words stand on the ground's page, and how far the ground gives way to them. */
  lid: SharedValue<number>;
  lidded: SharedValue<number>;
  sky: SharedValue<number>;
  /** How clearly the flags are seen, and when on the sessions' clock the first is set up. */
  flags: SharedValue<number>;
  flagsAt: SharedValue<number>;
  /** The one tile the camera goes close to, and how far those before it have made way. */
  spot: SharedValue<{ x: number; y: number } | null>;
  cleared: SharedValue<number>;
  /** How far the other weeks are gone, as this one comes down on Heute's. */
  alone: SharedValue<number>;
  /** 1 where the page stands on the keyboard: the road goes up with it. */
  gives: SharedValue<number>;
}

export function useWorld(first: Camera): World {
  const tx = useSharedValue(first.tx);
  const ty = useSharedValue(first.ty);
  const px = useSharedValue(first.px);
  const py = useSharedValue(first.py);
  const dist = useSharedValue(first.dist);
  const pitch = useSharedValue(first.pitch);
  const focal = useSharedValue(first.focal);
  const open = useSharedValue(0);
  const boxes = useSharedValue(0);
  const haze = useSharedValue(1);
  const stretch = useSharedValue(1);
  const sunk = useSharedValue(0);
  const ahead = useSharedValue(0);
  const aside = useSharedValue(0);
  const heading = useSharedValue(first.tx);
  const lanes = useSharedValue<readonly Lane[]>([]);
  const names = useSharedValue(0);
  const list = useSharedValue<NameList | null>(null);
  const moved = useSharedValue(1);
  const roll = useSharedValue(0);
  const press = useSharedValue<Press | null>(null);
  const down = useSharedValue(0);
  const hush = useSharedValue(1);
  const lit = useSharedValue(0);
  const chosen = useSharedValue(-1);
  const wave = useSharedValue(0);
  const swell = useSharedValue(0);
  const act = useSharedValue(0);
  const deep = useSharedValue(0);
  const lid = useSharedValue(0);
  const lidded = useSharedValue(0);
  const sky = useSharedValue(1);
  const flags = useSharedValue(0);
  const flagsAt = useSharedValue(0);
  const spot = useSharedValue<{ x: number; y: number } | null>(null);
  const cleared = useSharedValue(0);
  const alone = useSharedValue(0);
  const gives = useSharedValue(0);
  // Shared values are the same objects for as long as the page lives.
  const [world] = useState<World>(() => ({
    cam: { tx, ty, px, py, dist, pitch, focal },
    ...{ open, boxes, haze, stretch, sunk, ahead, aside, heading, lanes },
    ...{ names, list, moved, roll, press, down, hush, lit, chosen, wave, swell, act },
    ...{ deep, lid, lidded, sky, flags, flagsAt, spot, cleared, alone, gives },
  }));
  return world;
}
