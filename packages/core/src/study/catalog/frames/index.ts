/**
 * Every frame a part catalog may name. A family whose parts follow another framework ordinance (an older Fachbereich's
 * combination rules) adds a file for it here, one line below, and nothing else in this folder.
 */
import { AKU_2012 } from "./aku2012";
import { AOW_2012 } from "./aow2012";
import { AOW_2012_MF } from "./aow2012Mf";
import { AOW_8Y_2012 } from "./aow8y2012";
import { EKW_2018 } from "./ekw2018";
import { GESCHICHTE_2012 } from "./geschichte2012";
import { KRPO_2021 } from "./krpo2021";
import { BED_2015, MED_2018 } from "./lehramt";
import { MEW_2019 } from "./mew2019";
import { NEUPHIL_2017 } from "./neuphil2017";
import { POL_2018 } from "./pol2018";
import { POL_2019 } from "./pol2019";
import { SOZ_2018 } from "./soz2018";
import type { Frame } from "./types";
import { RHETORIK_2012 } from "./rhetorik2012";
import { UFG_2012 } from "./ufg2012";

export const FRAMES: readonly Frame[] = [
  KRPO_2021,
  BED_2015,
  MED_2018,
  GESCHICHTE_2012,
  NEUPHIL_2017,
  RHETORIK_2012,
  POL_2019,
  AOW_2012,
  AOW_2012_MF,
  AOW_8Y_2012,
  MEW_2019,
  AKU_2012,
  UFG_2012,
  SOZ_2018,
  POL_2018,
  EKW_2018,
];

export const FRAME_IDS: readonly string[] = FRAMES.map((frame) => frame.id);

export function frameOf(id: string): Frame | null {
  return FRAMES.find((frame) => frame.id === id) ?? null;
}

export type { Frame, Slot } from "./types";
