import type { ReactNode } from "react";
import type { SharedValue } from "react-native-reanimated";
import type { Travelled } from "../pages/Opening";
import type { Frame, Place, Step } from "../world/shots";

/** Where the student is, which is all the ground goes by: it follows the pages and never leads them. */
export interface SceneInput {
  frame: Frame;
  still: boolean;
  /** False once the student has answered everything. */
  asking: boolean;
  step: Step;
  /** From "Verbinden" until the university has said what the student studies. */
  reading: boolean;
  /** The university can't be reached from here. */
  away: boolean;
  /** How high the keyboard stands. */
  lift: SharedValue<number>;
  /** Where the page's words in the sky end. */
  spoken: SharedValue<number>;
}

/**
 * What lies behind the pages: on the phones the road, which moves, in the Windows app and a browser pictures of it. No page knows
 * which, and none waits for it.
 */
export interface Scene {
  view: ReactNode;
  /** The finger's reach over the road, between the picture and the words; null where nothing can be pushed. */
  hand: ReactNode;
  travelled: Travelled | null;
}

/** Where the camera stands for a page; null over the programmes, which have a place of their own. */
export function placeOf({ step, reading, away }: Pick<SceneInput, "step" | "reading" | "away">): Place | null {
  if (step === "programme") return null;
  if (step !== "login") return step;
  return reading ? "reading" : away ? "away" : "login";
}
