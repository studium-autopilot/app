import type { TextInputProps } from "react-native";
import type { Palette } from "./palette";

type Colours = Pick<TextInputProps, "selectionColor" | "cursorColor" | "selectionHandleColor">;

/**
 * The colours of selected text, a field's cursor and its handles. iOS draws `selectionColor` as a light wash under the text and
 * tints the cursor and handles with it: the accent. Android draws it as the highlight itself, opaque, so the accent's text tone
 * there hid the selected text (light on `#95bbff` in dark, dark on dark blue in light, review A1-9); there the highlight is
 * `selection`, the chosen chip's fill that text reads on in every look, and the cursor and handles keep the accent. `os` is
 * `Platform.OS`.
 */
export function selectionColours(colors: Pick<Palette, "accentText" | "selection">, os: string): Colours {
  if (os !== "android") return { selectionColor: colors.accentText };
  return { selectionColor: colors.selection, cursorColor: colors.accentText, selectionHandleColor: colors.accentText };
}
