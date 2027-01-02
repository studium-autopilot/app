import type { Camera } from "./camera";
import type { Frame } from "./shots";
import type { WorldView } from "./view";

const REST: Omit<WorldView, "cam" | "width" | "height" | "under" | "foot"> = {
  ...{ open: 1, boxes: 9, haze: 1, stretch: 1, leaving: false, sunk: 0 },
  ...{ names: 0, list: null, moved: 1, press: null, down: 0, hush: 1, lit: 0, chosen: -1, wave: 0, swell: 0 },
  ...{ deep: 0, lid: 0, lidded: 0, sky: 1, aside: 0, flags: 1, flagsAt: 0, spot: null, cleared: 0, alone: 0 },
};

/** The ground with everything on it in its place, seen from `cam`; `more` says what is still on its way. */
export const atRest = (frame: Frame, cam: Camera, more: Partial<WorldView> = {}): WorldView => ({
  ...REST,
  ...{ width: frame.width, height: frame.height, cam, under: frame.names - 14, foot: frame.bottom + 128 },
  ...more,
});
