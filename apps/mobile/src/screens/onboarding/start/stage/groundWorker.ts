/**
 * Draws the first start's ground in the Windows app and in a browser, beside the page: loading Skia, compiling it and recording the
 * road took the page up to half a second in one piece, in which no button answered. It gets what it draws from the page
 * (`messages.ts`), knows nothing of the student beyond that and answers one word.
 *
 * The page may not run WebAssembly. This file alone may, by a policy of its own (`apps/desktop/src/main/protocol.ts`).
 */
import CanvasKitInit from "canvaskit-wasm/bin/full/canvaskit";
import { JsiSkApi } from "@shopify/react-native-skia/lib/module/skia/web/JsiSkia";
import { JsiSkPathBuilder } from "@shopify/react-native-skia/lib/module/skia/web/JsiSkPathBuilder";
import { JsiSkCanvas } from "@shopify/react-native-skia/lib/module/skia/web/JsiSkCanvas";
import type { Skia as SkiaApi, SkPathBuilder } from "@shopify/react-native-skia";
import { assetBytes } from "../../../../native/assetBytes";
import type { Typeface, WorldFonts } from "../world/fonts";
import type { FromStage, SentFrame, ToStage } from "./messages";
import { painterOf } from "./painter";
import { paceOf, SMOOTH } from "./pace";

type Begin = Extract<ToStage, { kind: "begin" }>;
const answer = (said: FromStage) => postMessage(said);

/** What Skia asks for. We ask before it is even loaded, and take no context that only a slow stand-in for a graphics chip would draw. */
const CONTEXT = {
  ...{ alpha: true, premultipliedAlpha: true, antialias: false, depth: true, stencil: true },
  preserveDrawingBuffer: false,
} as const;

// Hundreds of shapes a frame go this way (`world/sides.ts`). As it comes the library makes three lists of every point and copies
// each shape twice before it is drawn, which was half of a frame's time.
JsiSkPathBuilder.prototype.detach = function () {
  const path = this.ref.detach();
  // `drawPath` takes it out and deletes it.
  return { ref: { snapshot: () => path }, dispose: () => undefined } as unknown as ReturnType<SkPathBuilder["detach"]>;
};
JsiSkPathBuilder.prototype.addPoly = function (points, close) {
  const flat = new Float32Array(points.length * 2);
  for (const [i, { x, y }] of points.entries()) {
    flat[i * 2] = x;
    flat[i * 2 + 1] = y;
  }
  this.ref.addPolygon(flat, close);
  return this;
};

async function facesOf(api: typeof SkiaApi, { faces }: Begin): Promise<WorldFonts> {
  const load = async (address: string | null) => {
    const bytes = address === null ? null : await assetBytes(address);
    return bytes && api.Typeface.MakeFreeTypeFaceFromData(api.Data.fromBytes(bytes));
  };
  const [display, bold, regular] = await Promise.all([load(faces.display), load(faces.bold), load(faces.regular)]);
  const made: Record<Typeface, typeof display> = { display, bold: bold ?? display, regular: regular ?? display };
  return (face, size) => api.Font(made[face] ?? undefined, size);
}

async function begin(asked: Begin) {
  const { canvas, density } = asked;
  const gl = canvas.getContext("webgl2", { ...CONTEXT, failIfMajorPerformanceCaveat: !asked.always });
  if (!gl) return "no graphics chip";
  const kit = await CanvasKitInit({ locateFile: () => asked.skia });
  const api = JsiSkApi(kit) as unknown as typeof SkiaApi;
  const painter = painterOf(api, await facesOf(api, asked), density);
  // The context from above once more: a canvas has only one.
  const chip = kit.MakeWebGLContext(kit.GetWebGLContext(canvas as unknown as HTMLCanvasElement));
  if (!chip) return "Skia can't draw with this graphics chip";
  const make = () => kit.MakeOnScreenGLSurface(chip, canvas.width, canvas.height, kit.ColorSpace.SRGB);
  let screen: { surface: NonNullable<ReturnType<typeof make>>; fine: number; width: number; height: number } | null =
    null;
  const screenFor = (width: number, height: number, fine: number) => {
    if (screen?.width === width && screen.height === height && screen.fine === fine) return screen.surface;
    screen?.surface.dispose();
    canvas.width = Math.round(width * fine);
    canvas.height = Math.round(height * fine);
    const surface = make();
    if (!surface) throw new Error("no surface to draw on");
    screen = { surface, fine, width, height };
    return surface;
  };
  const draw = (frame: SentFrame, fine: number) => {
    const surface = screenFor(frame.view.width, frame.view.height, fine);
    const on = new JsiSkCanvas(kit, surface.getCanvas());
    on.save();
    on.clear(api.Color("transparent"));
    on.scale(fine, fine);
    painter.draw(on as unknown as Parameters<typeof painter.draw>[0], frame);
    on.restore();
    surface.flush();
  };
  return { gl, painter, draw, always: asked.always };
}

type Stage = Exclude<Awaited<ReturnType<typeof begin>>, string>;
let stage: Stage | null = null;
/** Pixels a point: fewer where the computer needs it. */
let fine = 1;
let next: SentFrame | null = null;
let gone = false;

const never = (why: string, broken: boolean) => {
  if (gone) return;
  gone = true;
  answer({ kind: "never", why, broken });
};

/** Only the newest frame is drawn, as often as the screen shows one: one that came too late is nobody's any more. */
function show(frame: SentFrame): void {
  const asked = next !== null;
  next = frame;
  if (asked) return;
  requestAnimationFrame(() => {
    const now = next;
    next = null;
    if (now && stage && !gone) stage.draw(now, fine);
  });
}

function stand({ gl, draw, always }: Stage, frame: SentFrame, coming: readonly SentFrame[]): void {
  const timed = (one: SentFrame, density: number) => {
    const began = performance.now();
    draw(one, density);
    // Also what the graphics chip still has to do for it.
    gl.finish();
    return performance.now() - began;
  };
  const pace = paceOf(coming, fine, timed);
  if (pace.took > SMOOTH && !always) return never(`${Math.round(pace.took)} ms a frame`, false);
  fine = pace.density;
  draw(frame, fine);
  // The next frame the screen shows has it.
  requestAnimationFrame(() => requestAnimationFrame(() => answer({ kind: "stands", ...pace })));
}

async function hear(said: ToStage): Promise<void> {
  if (said.kind === "begin") {
    fine = said.density;
    const begun = await begin(said);
    if (typeof begun === "string") never(begun, false);
    else stage = begun;
  } else if (!stage || gone) return;
  else if (said.kind === "look") stage.painter.look(said.look);
  else if (said.kind === "road") stage.painter.road(said);
  else if (said.kind === "list") stage.painter.list(said.id, said.list);
  else if (said.kind === "stand") stand(stage, said.frame, said.coming);
  else show(said.frame);
}

/** One after the other: what is said while Skia loads waits for it. */
let heard: Promise<void> = Promise.resolve();
addEventListener("message", ({ data }: MessageEvent<ToStage>) => {
  heard = heard
    .then(() => hear(data))
    .catch((error: unknown) => never(error instanceof Error ? error.message : String(error), true));
});
