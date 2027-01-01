import { useMemo } from "react";
import { lightAt, litHeight, type Light } from "./light";
import { moonPhase, sunAt, type Sun } from "./sun";

export interface SkyNow {
  sun: Sun;
  /** The moon's age (`moonPhase`). */
  moon: number;
  light: Light;
}

/** The sky over Tübingen at this minute: every picture of Heute is lit by it. */
export function useSky(ms: number): SkyNow {
  const minute = Math.floor(ms / 60_000);
  const sun = useMemo(() => sunAt(minute * 60_000), [minute]);
  const { rising } = sun;
  const altitude = litHeight(sun.altitude);
  // By day and at night the light is the same for hours, and nothing lit by it is drawn again.
  const light = useMemo(() => lightAt({ altitude, rising }), [altitude, rising]);
  return useMemo(() => ({ sun, light, moon: moonPhase(minute * 60_000) }), [sun, light, minute]);
}
