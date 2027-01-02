import { ImageFormat, Skia } from "@shopify/react-native-skia";
import { PixelRatio, Platform } from "react-native";
import { createWorkletRuntime, scheduleOnRN, scheduleOnRuntime, type WorkletRuntime } from "react-native-worklets";
import type { RoadArt } from "./art";
import type { Camera } from "./camera";
import { atRest } from "./atRest";
import { drawRoad } from "./drawRoad";
import { drawTall } from "./flags";
import { drawHaze } from "./sky";
import type { WorldView } from "./view";
import type { NameList } from "./names";
import type { WorldPaints } from "./paints";
import type { Look } from "../ground/useLook";
import { closeShot, namesShot, shotOf, type Frame } from "./shots";

/** A picture that will be on the screen: a road, and how it is looked at then. */
interface Coming {
  art: RoadArt;
  view: WorldView;
}

/** The words can be read meanwhile, but nobody waits longer than that for the road. */
const LONGEST = 2500;
let runtime: WorkletRuntime | null = null;

/** Paints are set anew while a picture is drawn: another thread needs its own. */
function own<T>(of: T): T {
  if (typeof of !== "object" || of === null) return of;
  if ("setAlphaf" in of && "copy" in of) return (of as unknown as { copy: () => T }).copy();
  if (Object.getPrototypeOf(of) !== Object.prototype) return of;
  return Object.fromEntries(Object.entries(of).map(([key, value]) => [key, own(value)])) as T;
}

/**
 * Draws pictures that come later, on a thread of their own and where nobody sees them. The first drawing that needs a shader has to
 * wait until the system has compiled it, and the screen with it: at the very first start the mark stood still for up to three
 * seconds. What another thread has asked for before, the system hands out at once. Only on iOS, whose compiler keeps its
 * results for the whole app.
 */
function warm(pictures: readonly Coming[], paints: WorldPaints): Promise<void> {
  if (Platform.OS !== "ios") return Promise.resolve();
  runtime ??= createWorkletRuntime({ name: "ground" });
  const on = runtime;
  const density = PixelRatio.get();
  const mine = own(paints);
  return new Promise((resolve) => {
    // A picture that can't be drawn there is drawn for the first time on the screen, as before.
    setTimeout(resolve, LONGEST);
    scheduleOnRuntime(on, () => {
      "worklet";
      for (const { art, view } of pictures) {
        const surface = Skia.Surface.MakeOffscreen(view.width * density, view.height * density, {
          colorSpace: "display-p3",
        });
        if (!surface) break;
        const canvas = surface.getCanvas();
        canvas.scale(density, density);
        drawRoad(canvas, art, mine, view, 0);
        drawHaze(canvas, mine, view);
        surface.flush();
        surface.dispose();
      }
      scheduleOnRN(resolve);
    });
  });
}

/**
 * The first picture, painted without the graphics chip: that has to be made ready first, and the mark was alone on the page for so
 * long. The student reads and looks meanwhile; then the ground itself takes its place, the same to the eye, and begins to move.
 */
export function firstPicture(
  art: RoadArt,
  paints: WorldPaints,
  frame: Frame,
  cam: Camera,
  still: boolean,
): string | null {
  const density = Math.min(3, PixelRatio.get());
  const surface = Skia.Surface.Make(Math.round(frame.width * density), Math.round(frame.height * density));
  if (!surface) return null;
  const canvas = surface.getCanvas();
  canvas.clear(paints.sky.getColor());
  canvas.scale(density, density);
  const view = atRest(frame, cam, still ? {} : { open: 0, boxes: 0 });
  drawRoad(canvas, art, paints, view, 0);
  drawHaze(canvas, paints, view);
  if (still) drawTall(canvas, art, paints, view, 0);
  surface.flush();
  const image = surface.makeImageSnapshot();
  return `data:image/jpeg;base64,${image.encodeToBase64(ImageFormat.JPEG, 93)}`;
}

/** What the way to the first page shows: the bare calendar, the tiles as they come, and the page as it stands. */
export function warmOpening(art: RoadArt, look: Look, frame: Frame, today: number): Promise<void> {
  const { cam } = shotOf("start", frame, { today, lane: 0, words: 0 });
  return warm(
    [
      { art, view: atRest(frame, cam, { open: 0, boxes: 0 }) },
      { art, view: atRest(frame, cam, { open: 0.6, boxes: 0.3 }) },
      { art, view: atRest(frame, cam, {}) },
    ],
    look.paints(),
  );
}

/** Everything after it, up to the way into Heute. */
export function warmRest(
  art: RoadArt,
  look: Look,
  frame: Frame,
  today: number,
  list: NameList,
  far: number,
): Promise<void> {
  const at = (step: "login" | "semester" | "week") =>
    shotOf(step, frame, { today, lane: 0, words: frame.names + 150 }).cam;
  const names = namesShot(frame, 0, far);
  const lid = frame.names + 150;
  return warm(
    [
      { art, view: atRest(frame, at("login"), { wave: 0.5, swell: 1 }) },
      { art, view: atRest(frame, names, { names: 0.4, open: 0.5, list, sky: 0 }) },
      {
        art,
        view: atRest(frame, names, { names: 1, open: 0, list, press: { on: "row", at: 1, column: 0 }, down: 0.5 }),
      },
      { art, view: atRest(frame, names, { names: 0.7, open: 0.3, list, lit: 0.6, chosen: 2 }) },
      { art, view: atRest(frame, at("semester"), { lid, lidded: 1 }) },
      { art, view: atRest(frame, at("week"), { boxes: 0.4 }) },
      { art, view: atRest(frame, closeShot(frame, 0, { x: 1.5, y: 1.6 }).cam, {}) },
      { art, view: atRest(frame, { ...at("semester"), pitch: 74 }, { haze: 0.4, flags: 0.4, alone: 0.5 }) },
      {
        art,
        view: atRest(frame, { ...at("semester"), pitch: 90 }, { haze: 0, flags: 0, stretch: 1.02 }),
      },
    ],
    look.paints(),
  );
}
