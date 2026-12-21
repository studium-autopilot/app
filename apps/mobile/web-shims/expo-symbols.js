/**
 * Web export (also the Windows app) and Android, through metro.config.mjs: `expo-symbols` draws SF Symbols on iOS only, and its
 * own view elsewhere draws a Material Symbol only when named by one. This view takes the app's SF name and draws the glyph
 * `materialSymbols.js` names for the platform, from the Material Symbols fonts expo-symbols bundles: the outlined one, and for a
 * `.fill` name the filled one (the same glyphs at the same code points; 1.4 MB, loaded the first time a filled glyph shows).
 * Unlike expo-symbols' own view it draws at once where its font is loaded, loads the font a changed name needs (a chapter ticked
 * off) and keeps the glyph at its size under Android's font scale, as iOS keeps a symbol's. Weights stay regular, as there.
 */
import React, { useEffect, useState } from "react";
import { Platform, Text, View } from "react-native";
import { isLoaded, loadAsync } from "expo-font";
import outlined from "expo-symbols/androidWeights/regular";
import { MaterialSymbols_400Regular_Filled } from "@expo-google-fonts/material-symbols/400Regular_Filled";
import GLYPHS from "expo-symbols/build/android/symbols.json";
import { materialSymbol } from "./materialSymbols.js";

const OUTLINED = { family: outlined.name, source: outlined.font };
const FILLED = { family: "MaterialSymbols_400Regular_Filled", source: MaterialSymbols_400Regular_Filled };

/** Whether a font can draw now; one that can't yet is loaded, and the view draws again once it is. */
function useFont(font) {
  const ready = isLoaded(font.family);
  const [, setLoaded] = useState(null);
  useEffect(() => {
    if (ready) return undefined;
    // A view gone before its font loaded (a list scrolled past) draws nothing more.
    let mounted = true;
    loadAsync({ [font.family]: font.source }).then(
      () => mounted && setLoaded(font.family),
      () => {},
    );
    return () => {
      mounted = false;
    };
  }, [font, ready]);
  return ready;
}

/** The app's `SymbolView` props; `weight`, iOS only, is left out. A name without a glyph draws nothing in its box. */
export function SymbolView({ name, size = 24, tintColor, style, weight: _weight, ...viewProps }) {
  const symbol = typeof name === "string" ? materialSymbol(name, Platform.OS) : null;
  const font = symbol?.filled ? FILLED : OUTLINED;
  const ready = useFont(font);
  const glyph =
    symbol && ready
      ? React.createElement(
          Text,
          {
            "aria-hidden": true,
            allowFontScaling: false,
            numberOfLines: 1,
            style: { fontFamily: font.family, color: tintColor, fontSize: size, lineHeight: size },
          },
          String.fromCodePoint(GLYPHS[symbol.glyph]),
        )
      : null;
  return React.createElement(
    View,
    { collapsable: false, ...viewProps, style: [{ width: size, height: size }, style] },
    glyph,
  );
}
