/** The serif at any size: the designs' numbers and names. */
import { Platform, useWindowDimensions, type TextStyle } from "react-native";
import { DISPLAY_FONT, displayWidth, textScale, Txt } from "../../../ui";

/** The line Vollkorn's own ascent and descent ask for, in shares of its size. */
export const FULL_LINE = 1.4;

/**
 * A number or a name in the serif; `size` in points at the default text size, growing as the display serif does (`textScale`).
 *
 * iOS takes what a line is lower than the font's own off its top and cuts the letters there ("90" without its head), where a
 * browser lets them stand out. So the line is always a full one, and margins under zero give back what it is more than `leading`:
 * the letters stand where they would, on every platform.
 */
export function Serif({
  children,
  size,
  colour,
  center,
  leading = 1.12,
  wraps,
  style,
}: {
  children: string;
  size: number;
  colour?: string;
  center?: boolean;
  /** Its line in shares of its size. */
  leading?: number;
  /** May take several lines, which keep `leading` between them; not where a row stands on its baseline, which leaves padding out. */
  wraps?: boolean;
  style?: TextStyle;
}) {
  const scale = textScale("display", useWindowDimensions().fontScale);
  const line = Math.round(size * leading);
  const full = Math.max(line, Math.ceil(size * FULL_LINE));
  // Margins and padding don't grow with the text as its line does.
  const more = (full - line) * scale;
  return (
    <Txt
      variant="display"
      center={center}
      style={[
        { fontFamily: DISPLAY_FONT, fontSize: size, lineHeight: wraps ? line : full },
        wraps && Platform.OS !== "ios" ? null : { marginVertical: -more / 2 },
        wraps && Platform.OS === "ios" ? { paddingTop: more } : null,
        colour ? { color: colour } : null,
        style,
      ]}
    >
      {children}
    </Txt>
  );
}

/** The largest size up to `wanted` at which `text` stays on one line of `room` points, drawn `scale` times larger (`textScale`). */
export function serifFit(text: string, wanted: number, room: number, scale: number): number {
  const width = displayWidth(text, wanted) * scale * 1.03;
  return width <= room ? wanted : (wanted * room) / width;
}
