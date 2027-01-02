import type { Look as Colours } from "../../../../ui/tokens";
import type { Typeface } from "../world/fonts";
import type { GroundFrame } from "../world/frame";
import type { NameList } from "../world/names";
import type { RoadHow } from "../world/recordRoad";
import type { Road } from "../world/roadModel";
import type { SceneryAt } from "../world/scenery";
import type { Lane } from "../world/useWorld";
import type { WorldView } from "../world/view";

/** What the ground is painted with and how large: the worker makes its paints from it. */
export interface StageLook extends Omit<SceneryAt, "density"> {
  colours: Colours;
}

/** A frame on its way to the worker: roads and lists lie there already and are called by their number. */
export interface SentFrame extends Omit<GroundFrame, "view" | "lanes"> {
  view: Omit<WorldView, "list">;
  list: number | null;
  lanes: readonly (Omit<Lane, "art"> & { road: number })[];
}

/** What the page tells the worker that draws the ground. */
export type ToStage =
  | {
      kind: "begin";
      canvas: OffscreenCanvas;
      density: number;
      /** Drawn however slowly: for the web harness, whose machine has no graphics chip. */
      always: boolean;
      /** Where Skia's WebAssembly and the faces are served; a face that isn't there is written in the display face. */
      skia: string;
      faces: Readonly<Record<Typeface, string | null>>;
    }
  | { kind: "look"; look: StageLook }
  | { kind: "road"; id: number; road: Road; column: number; how: RoadHow | undefined }
  | { kind: "list"; id: number; list: NameList }
  /** The first picture, and those it goes on with: how fast they are drawn says whether the ground moves at all. */
  | { kind: "stand"; frame: SentFrame; coming: readonly SentFrame[] }
  | { kind: "frame"; frame: SentFrame };

/**
 * And what it answers, once: the first picture stands, or this computer doesn't draw the ground and why. `broken`: that is no matter
 * of the computer but a fault of ours.
 */
export type FromStage =
  | { kind: "stands"; density: number; took: number }
  | { kind: "never"; why: string; broken: boolean };
