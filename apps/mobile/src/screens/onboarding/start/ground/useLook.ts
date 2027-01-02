import { matchFont, Skia, useTypeface } from "@shopify/react-native-skia";
import { useCallback, useMemo } from "react";
import { PixelRatio, Platform } from "react-native";
import vollkorn from "../../../../../assets/fonts/VollkornLF-Medium.ttf";
import { systemFace, type ROW_TYPE, type WorldFonts } from "../world/fonts";
import { worldInk } from "../world/ink";
import type { Measure } from "../world/names";
import { ownPaints } from "../world/ownPaints";
import { worldPaints } from "../world/paints";
import { roadArt, type RoadHow } from "../world/recordRoad";
import type { Road } from "../world/roadModel";
import { useMeasures } from "./useMeasures";

/** Made when it is first asked for. */
function later<T>(make: () => T): () => T {
  let made: { it: T } | null = null;
  return () => (made ??= { it: make() }).it;
}

/** The ground's colours and faces, and the measures it shares with Heute's week, so that the week can come down on it. */
export function useLook() {
  const serif = useTypeface(vollkorn);
  const fonts = useCallback<WorldFonts>(
    (face, size) => {
      if (face === "display" && serif) return Skia.Font(serif, size);
      const fontWeight = face === "display" ? "500" : face === "bold" ? "600" : "400";
      return matchFont({ fontFamily: systemFace(Platform.OS), fontSize: size, fontWeight });
    },
    [serif],
  );
  const measures = useMeasures();
  return useMemo(() => {
    const { theme, width, height, light, roofs, column, hour, codes, key } = measures;
    const ink = worldInk(theme);
    // Only once the mark stands on the screen: painting the town takes a moment, and the splash would stand that much longer.
    const paints = later(() =>
      worldPaints(Skia, ink, fonts, { width, height, density: Math.min(3, PixelRatio.get()), ...light }),
    );
    // A road is recorded while the ground draws: with the shared paints it would keep whatever alpha they have at that moment.
    const recording = later(() => ownPaints(paints(), Skia));
    const wide = (line: keyof typeof ROW_TYPE) => (text: string) => {
      const font = paints().row[line];
      return font.getGlyphWidths(font.getGlyphIDs(text)).reduce((sum, one) => sum + one, 0);
    };
    const measure: Measure = {
      ...{ large: wide("large"), small: wide("small"), fine: wide("fine") },
      ...{ degree: wide("degree"), meta: wide("meta") },
    };
    return {
      /** The faces are loaded: what is made from now on needn't be made again. */
      ready: serif !== null,
      ...{ paints, roofs, column, hour, codes, key },
      measure: () => measure,
      art: (road: Road, how?: RoadHow) => roadArt(Skia, road, { ink, fonts, paints: recording() }, column, how),
    };
    // The light is the first moment's: the sun doesn't move while the student answers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [measures.key, fonts, serif]);
}

export type Look = ReturnType<typeof useLook>;
