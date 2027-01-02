import { SPACE } from "../../ui/tokens";

/**
 * How far a page scrolls so that what begins at `y` in its content stands at the top in sight: below the `covered` points the
 * status bar lies over. Without them an iPad's "Läuft" stood behind the clock.
 */
export const focusOffset = (y: number, covered: number) => Math.max(0, y - covered - SPACE.l);
