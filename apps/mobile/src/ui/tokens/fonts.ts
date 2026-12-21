import { useFonts } from "expo-font";
import vollkornMedium from "../../../assets/fonts/VollkornLF-Medium.ttf";
import { DISPLAY_FONT } from "./theme";

/**
 * Loads the display serif from the bundle at runtime, so it ships in an over-the-air update (a font in `app.config.ts` would
 * need a new binary). True once the font is usable or failed to load; text then falls back to the system font.
 */
export function useAppFonts(): boolean {
  const [loaded, error] = useFonts({ [DISPLAY_FONT]: vollkornMedium });
  return loaded || error !== null;
}
