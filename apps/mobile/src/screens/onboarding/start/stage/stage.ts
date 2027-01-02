import canvasKit from "canvaskit-wasm/bin/full/canvaskit.wasm";
import type { RoadArt } from "../world/art";
import type { Typeface } from "../world/fonts";
import type { GroundFrame } from "../world/frame";
import type { NameList } from "../world/names";
import type { RoadHow } from "../world/recordRoad";
import type { Road } from "../world/roadModel";
import type { FromStage, SentFrame, StageLook, ToStage } from "./messages";

/** From the road's first tile to its first picture, in ms: whoever waits longer has pictures of it. */
const LONGEST = 6000;
/** Finer than that nobody sees it, and the graphics chip would. */
const FINEST = 2;

/**
 * `moves` or `pictures`, set by the web harness before the page's own scripts (`scripts/web-page.mjs`), in its export only: what a
 * journey meets may not hang on how busy its computer is. Not in the address: the router has changed that by the time this loads.
 */
const PINNED =
  process.env.EXPO_PUBLIC_SA_DEBUG === "1"
    ? (globalThis as { __saGround?: "moves" | "pictures" }).__saGround
    : undefined;
const ALWAYS = PINNED === "moves";

/** The page's side of the worker that draws the ground (`groundWorker.ts`). */
export interface Stage {
  /** Lies on the page; what is on it comes from the worker. */
  element: HTMLCanvasElement;
  look: (look: StageLook) => void;
  road: (road: Road, column: number, how?: RoadHow) => RoadArt;
  /** Draws the first picture and tries those after it. False where this computer can't draw the ground, or not smoothly. */
  stand: (frame: GroundFrame, coming: readonly GroundFrame[]) => Promise<boolean>;
  show: (frame: GroundFrame) => void;
  /** A journey looks at the moving ground, however slow its computer is. */
  always: boolean;
  end: () => void;
}

/** For a browser that has no way to draw beside the page. */
const none = (element: HTMLCanvasElement): Stage => ({
  ...{ element, always: ALWAYS, look: () => undefined, show: () => undefined, end: () => undefined },
  ...{ road: laid, stand: () => Promise.resolve(false) },
});

/** What the page goes by of a road; its weeks are recorded where they are drawn. */
const laid = (road: Road): RoadArt => ({
  ...{ road, key: road.key, depth: road.depth, boxed: road.boxed, dated: road.dated, readable: 0, weeks: [] },
});

/** Starts the worker. */
export function openStage(faces: Readonly<Record<Typeface, string | null>>): Stage {
  const element = document.createElement("canvas");
  if (PINNED === "pictures" || typeof Worker === "undefined" || !("transferControlToOffscreen" in element))
    return none(element);
  const canvas = element.transferControlToOffscreen();
  const worker = new Worker(new URL("./groundWorker", import.meta.url));
  const tell = (said: ToStage, hand: Transferable[] = []) => worker.postMessage(said, hand);
  const answered = new Promise<boolean>((resolve) => {
    worker.addEventListener("message", ({ data }: MessageEvent<FromStage>) => {
      // The student has the pictures then and misses nothing; the journeys and the smoke test have to hear of it.
      if (data.kind === "never" && data.broken) reportError(new Error(`The ground's worker: ${data.why}`));
      resolve(data.kind === "stands");
    });
    worker.addEventListener("error", () => resolve(false));
  });
  const skia = new URL(canvasKit, location.href).href;
  tell({ kind: "begin", canvas, density: Math.min(FINEST, devicePixelRatio), skia, faces, always: ALWAYS }, [canvas]);

  /** The number of what lies with the worker already. */
  const roads = new WeakMap<RoadArt, number>();
  let list: { it: NameList; id: number } | null = null;
  let count = 0;
  const listed = (it: NameList | null): number | null => {
    if (!it) return null;
    if (list?.it !== it) {
      list = { it, id: ++count };
      tell({ kind: "list", id: list.id, list: it });
    }
    return list.id;
  };
  const sent = ({ view: { list: names, ...view }, lanes, sunk, act }: GroundFrame): SentFrame => ({
    ...{ view, sunk, act, list: listed(names) },
    lanes: lanes.flatMap(({ art, ...lane }) => {
      const road = roads.get(art);
      return road === undefined ? [] : [{ ...lane, road }];
    }),
  });
  return {
    element,
    always: ALWAYS,
    look: (look) => tell({ kind: "look", look }),
    road: (road, column, how) => {
      const id = ++count;
      tell({ kind: "road", id, road, column, how });
      const art = laid(road);
      roads.set(art, id);
      return art;
    },
    stand: (frame, coming) => {
      tell({ kind: "stand", frame: sent(frame), coming: coming.map(sent) });
      const late = new Promise<boolean>((resolve) => setTimeout(() => resolve(false), LONGEST));
      return ALWAYS ? answered : Promise.race([answered, late]);
    },
    show: (frame) => tell({ kind: "frame", frame: sent(frame) }),
    end: () => worker.terminate(),
  };
}
