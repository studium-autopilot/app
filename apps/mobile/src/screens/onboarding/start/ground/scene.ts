import type { ReactNode } from "react";
import type { SharedValue } from "react-native-reanimated";
import type { Travelled } from "../pages/Opening";
import type { Words } from "../pages/Waiting";
import type { Own } from "../model/useOwn";
import type { NameItem } from "../world/names";
import type { Frame, Place, Step } from "../world/shots";

/** Where a tapped name's first line stood on its key, and how large: it flies on from there as the next page's title. */
export interface From {
  x: number;
  /** Its baseline. */
  base: number;
  size: number;
}

/** A list the student chooses from, whoever draws it. */
export interface ListInput {
  on: boolean;
  /** Changes with every other list: the page begins at its top again. */
  page: string;
  items: readonly NameItem[];
  note: string | null;
  /** `from` is null where the name doesn't fly. */
  onChoose: (key: string, from: From | null) => void;
}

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
  list: ListInput;
  /** The student's semester, as soon as they have said it. */
  own: Own | null;
  /** The student is signed in: what the app has of them is theirs. */
  signed: boolean;
  /** Where the words over the week end: it lies under them. */
  foot: number;
  /** The app is set up, and Heute may come from under the first start; its greeting names the student. */
  arriving: boolean;
  name: string;
  /** Heute stands there, and nothing of the first start is left over it. */
  onLanded: () => void;
  /** The student pushed the ground to the semester before theirs or after it. */
  onStep: (by: 1 | -1) => void;
}

/**
 * What lies behind the pages: on the phones the road, which moves, in the Windows app and a browser pictures of it. No page knows
 * which, and none waits for it.
 */
export interface Scene {
  /** With the page's own ground under it: that goes as well when Heute comes. */
  view: ReactNode;
  /** The finger's reach over the road, between the picture and the words; null where nothing can be pushed. */
  hand: ReactNode;
  /** The list to choose from, over the picture. */
  rows: ReactNode;
  travelled: Travelled | null;
  /** What stands over the finished week. */
  said: Words | null;
}

/** Where the camera stands for a page; null over a list, which has a place of its own. */
export function placeOf({ step, reading, away }: Pick<SceneInput, "step" | "reading" | "away">): Place | null {
  if (step === "programme") return null;
  if (step !== "login") return step;
  return reading ? "reading" : away ? "away" : "login";
}
