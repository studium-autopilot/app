import { groundAt, project, type Camera } from "./camera";

/**
 * The first start's places: the opening, the sign-in, the wait for the university, the programmes to choose from, what is known of
 * the student (to confirm or to choose), and the week as it is complete.
 */
export type Step = "start" | "login" | "reading" | "programme" | "semester" | "week";

/** The camera's places: the pages, and the sign-in page where the university can't be reached (`away`). */
export type Place = Exclude<Step, "programme"> | "away";

export interface Frame {
  width: number;
  height: number;
  /** The safe area's top and bottom. */
  top: number;
  bottom: number;
  /** Where the programmes begin under their title. */
  names: number;
  /** The text sizes for low vision: the words need more of the sky, so the ground lies lower. */
  large: boolean;
  /** An iPad, or a window as large: the words are set larger there. */
  wide: boolean;
}

/** How much larger an iPad sets the words. */
export const WIDE = 1.36;
export const sized = (size: number, frame: Pick<Frame, "wide">): number =>
  frame.wide ? Math.round(size * WIDE) : size;

export interface Shot {
  cam: Camera;
  open: number;
  /** Down to here the page's words stand on the ground's own page: it runs in under them. Null where the words have the sky. */
  lid: number | null;
}

/** Where the button stands: an iPhone with a home key has no safe area there, but the button keeps its distance. */
/** Android's three buttons are a bar this high at least; a line to swipe on is lower. */
const BUTTONS = 40;
/** Where the page ends for what the thumb presses: into the room of a line to swipe on it may reach, over a bar of buttons it stands. */
export const pageFoot = (inset: number): number => (inset > BUTTONS ? inset + 12 : inset);

const foot = ({ height, bottom }: Pick<Frame, "height" | "bottom">): number => height - Math.max(bottom, 16);
/** The room the button takes over it. */
const BUTTON = 94;
/** The button itself, and the sign-in's form over it with the promise in two lines or, on a narrow phone, in three. */
const KEYED = 61;
const FORM = 166;
const TALL_FORM = 186;
/** Where the days' names have their line, before the week's near edge. */
const NAMED = -0.32;

const tan = (degrees: number) => Math.tan((degrees * Math.PI) / 180);

/** A shot said as one sees it: where the horizon is, where the point looked at stands, and how large a day is there. */
function looking(at: {
  horizon: number;
  px: number;
  py: number;
  day: number;
  pitch: number;
  tx: number;
  ty: number;
}): Camera {
  const focal = (at.py - at.horizon) / tan(at.pitch);
  return { tx: at.tx, ty: at.ty, px: at.px, py: at.py, dist: focal / at.day, pitch: at.pitch, focal };
}

/** The same, raised until the names of this week's days stand whole over what lies at `line`: "Heute" is where the road begins. */
function naming(at: Omit<Parameters<typeof looking>[0], "py">, line: number): Camera {
  let py = line;
  for (let i = 0; i < 12; i++) py += line - 10 - project(looking({ ...at, py }), at.tx, NAMED, 0).y;
  return looking({ ...at, py });
}

/** How much smaller the first of the programmes is than the nearest. */
const FAR_ROW = 0.93;
const NAMES_PITCH = 76;

/**
 * Over the programmes: steep enough to read them as a page, not so steep that they are one. The rows run from under the title to
 * the lower edge, whose nearest one takes the screen's width. `far` is the far end of the list on the ground.
 */
export function namesShot(frame: Frame, lane: number, far: number): Camera {
  const { width, height, names: top } = frame;
  const last = height - 24;
  const near = (Math.min(width, 620) - 18) / 5;
  const horizon = (top - FAR_ROW * last) / (1 - FAR_ROW);
  return looking({ horizon, px: width / 2, py: top, day: near * FAR_ROW, pitch: NAMES_PITCH, tx: 2.5 + lane, ty: far });
}

/** Points of the screen for a unit of the ground, over the height the programmes have: how a finger's way becomes theirs. */
export function namesScale(frame: Frame): number {
  const cam = namesShot(frame, 0, 0);
  const last = frame.height - 24;
  return (last - frame.names) / (groundAt(cam, cam.px, frame.names).y - groundAt(cam, cam.px, last).y);
}

/** What a shot needs to know besides the page. */
export interface Scene {
  /** Today's column, 0 to 4. */
  today: number;
  /** The road of the chosen semester. */
  lane: number;
  /** Where the words over the week end. */
  words: number;
}

/**
 * Where the camera stands, each place with its reason: low and close for the first picture, back over the whole road for the
 * sign-in, from above to read the week, low over today when it is complete.
 */
export function shotOf(step: Place, frame: Frame, { today, lane, words }: Scene): Shot {
  const { width, height, large, wide } = frame;
  const across = acrossOf(frame);
  // Today stands left of the middle on a Monday, right of it on a Friday.
  const lean = today + 0.5 - 2.5;
  if (step === "start") {
    const at = {
      horizon: height * (large ? 0.6 : wide ? 0.475 : 0.457),
      px: width / 2,
      day: across / 4.1,
      pitch: 33,
      tx: 2.5 + lean * 0.42,
      ty: 0.6,
    };
    // Large text and an iPad on its side leave the road too little height for its days' names.
    const cam =
      large || width > height
        ? looking({ ...at, py: height * (large ? 0.88 : 0.86) })
        : naming(at, foot(frame) - KEYED);
    return { cam, open: 1, lid: null };
  }
  // Large text needs the page for itself: the words stand on the ground's own there, as over the week, and the town makes way.
  if (large && (step === "login" || step === "away"))
    return above(frame, lane, height * (step === "away" ? 0.66 : 0.56));
  if (step === "login" || step === "reading" || step === "away") {
    const login = step === "login";
    const at = {
      // Where the page has more to say the sky is taller, and with two keys at the foot the road needs less room than with a slab.
      horizon: height * (large ? 0.57 : login ? 0.392 : step === "away" ? 0.47 : 0.42),
      px: width / 2,
      day: across / (login ? 5.5 : step === "away" ? 5.2 : 4.9),
      pitch: login ? 38 : 34,
      tx: 2.5 + lane,
      ty: 0,
    };
    const form = foot(frame) - KEYED - 12 - (width < 390 ? TALL_FORM : FORM);
    const cam = login ? naming(at, form) : looking({ ...at, py: step === "away" ? foot(frame) - 176 : height * 0.86 });
    return { cam, open: 1, lid: null };
  }
  if (step === "week") {
    const cam = looking({
      horizon: height * (large ? 0.54 : 0.36),
      px: width / 2,
      py: height * 0.9,
      day: across / 3.1,
      pitch: 38,
      tx: 2.5 + lane + lean * 0.62,
      ty: 0.25,
    });
    return { cam, open: 1, lid: null };
  }
  return above(frame, lane, words);
}

/** From above, so that every tile can be read; the week ends over the button, and the ground runs in under the page's words. */
function above(frame: Frame, lane: number, lid: number): Shot {
  const { width, height, wide } = frame;
  const cam = looking({
    horizon: -height * 0.24,
    px: width / 2,
    // The names of the days under it are larger on an iPad.
    py: foot(frame) - BUTTON - (wide ? 32 : 0),
    day: acrossOf(frame) / 5.2,
    pitch: 62,
    tx: 2.5 + lane,
    ty: 0,
  });
  return { cam, open: 1, lid };
}

/** The width a picture fills: a phone's whole one, and as much of an iPad's as keeps the road a road. */
function acrossOf({ width, height, wide }: Frame): number {
  return wide ? Math.min(width * (height > width ? 0.92 : 0.7), height * 0.95) : width;
}

/** Close before one tile or flag of this week, so that it can be read from where one stands. */
export function closeShot(frame: Frame, lane: number, at: { x: number; y: number }): Shot {
  const { width, height, wide, large } = frame;
  const across = wide ? Math.min(width * 0.7, height * 0.7) : width;
  const cam = looking({
    horizon: height * (large ? 0.56 : width > height ? 0.35 : 0.4),
    px: width / 2,
    py: height * (large ? 0.82 : 0.68),
    day: across / 2.2,
    // A wide screen shows an hour flatter than a phone does: there we look down on it more steeply.
    pitch: wide ? 52 : 34,
    // The tile stands in the middle, but the ground doesn't end beside it.
    tx: lane + Math.min(4.1, Math.max(0.9, at.x)),
    ty: at.y,
  });
  return { cam, open: 1, lid: null };
}

/** The very first picture: the days still closed, a calendar, and today a little way up the road (`back`), where we come to rest. */
export function before(frame: Frame, today: number, back: number): Camera {
  const { cam } = shotOf("start", frame, { today, lane: 0, words: 0 });
  return { ...cam, ty: cam.ty - back, pitch: cam.pitch + 3 };
}

/** Straight down on this week, each hour where Heute has it. `tall`: its hours' height there. */
export function landed(
  frame: Frame,
  lane: number,
  depth: number,
  at: { grid: { x: number; y: number; width: number }; column: number; tall: number },
): Camera {
  const { grid, column, tall } = at;
  const focal = frame.height * 0.74;
  // The ground's own proportion: drawn a little taller (`stretch`) it still ends at the near edge.
  return {
    tx: 2.5 + lane,
    ty: 0,
    px: grid.x + grid.width - 2.5 * column,
    py: grid.y + tall,
    dist: focal / column,
    pitch: 90,
    focal,
  };
}
