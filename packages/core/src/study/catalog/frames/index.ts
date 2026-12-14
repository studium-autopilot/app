/**
 * Every frame a part catalog may name. A family whose parts follow another framework ordinance (an older Fachbereich's
 * combination rules) adds a file for it here, one line below, and nothing else in this folder.
 */
import { KRPO_2021 } from "./krpo2021";
import { BED_2015, MED_2018 } from "./lehramt";
import { POL_2018 } from "./pol2018";
import { POL_2019 } from "./pol2019";
import type { Frame } from "./types";

export const FRAMES: readonly Frame[] = [KRPO_2021, BED_2015, MED_2018, POL_2019, POL_2018];

export const FRAME_IDS: readonly string[] = FRAMES.map((frame) => frame.id);

export function frameOf(id: string): Frame | null {
  return FRAMES.find((frame) => frame.id === id) ?? null;
}

export type { Frame, Slot } from "./types";
