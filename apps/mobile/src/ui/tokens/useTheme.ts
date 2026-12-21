import { createContext, useContext, useMemo } from "react";
import { useColorScheme } from "react-native";
import { DEFAULT_COLOUR_SET, lookOf, themeFor, type ColourSet, type Theme } from "./theme";

const ColourSetContext = createContext<ColourSet>(DEFAULT_COLOUR_SET);

/** The student's colour set for every `useTheme` below it; the root layout fills it from the device setting. */
export const ColourSetProvider = ColourSetContext.Provider;

/**
 * The theme of the current appearance in the student's colour set; the root layout applies the appearance setting with
 * `Appearance.setColorScheme`.
 */
export function useTheme(): Theme {
  const scheme = useColorScheme() === "dark" ? "dark" : "light";
  const colourSet = useContext(ColourSetContext);
  return useMemo(() => themeFor(lookOf(scheme, colourSet)), [scheme, colourSet]);
}
