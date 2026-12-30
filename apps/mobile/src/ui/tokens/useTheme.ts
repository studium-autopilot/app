import { createContext, useContext, useMemo } from "react";
import { useColorScheme } from "react-native";
import { posterTheme } from "./poster";
import { DEFAULT_COLOUR_SET, lookOf, themeFor, type ColourSet, type Theme } from "./theme";

const ColourSetContext = createContext<ColourSet>(DEFAULT_COLOUR_SET);

/** The student's colour set for every `useTheme` below it; the root layout fills it from the device setting. */
export const ColourSetProvider = ColourSetContext.Provider;

const PosterContext = createContext(false);
/** Everything below it stands on a poster (`tokens/poster.ts`) and takes its colours. */
export const PosterScope = PosterContext.Provider;

/**
 * The theme of the current appearance in the student's colour set; the root layout applies the appearance setting with
 * `Appearance.setColorScheme`. On a poster its colours are the poster's.
 */
export function useTheme(): Theme {
  const scheme = useColorScheme() === "dark" ? "dark" : "light";
  const colourSet = useContext(ColourSetContext);
  const poster = useContext(PosterContext);
  return useMemo(() => {
    const theme = themeFor(lookOf(scheme, colourSet));
    return poster ? posterTheme(theme) : theme;
  }, [scheme, colourSet, poster]);
}
