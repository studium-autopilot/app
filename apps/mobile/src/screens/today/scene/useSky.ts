import { useMemo } from "react";
import { lightAt, type Light } from "./light";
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
  return useMemo(() => {
    const sun = sunAt(minute * 60_000);
    return { sun, light: lightAt(sun), moon: moonPhase(minute * 60_000) };
  }, [minute]);
}
