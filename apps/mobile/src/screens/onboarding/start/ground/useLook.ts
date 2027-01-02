import { matchFont, Skia, useTypeface } from "@shopify/react-native-skia";
import { useCallback, useMemo } from "react";
import { PixelRatio, Platform, useWindowDimensions } from "react-native";
import vollkorn from "../../../../../assets/fonts/VollkornLF-Medium.ttf";
import { SPACE, textScale, useLayout, useTheme } from "../../../../ui";
import { hourAtSize, hourAxis } from "../../../../ui/charts/pure";
import { useNow } from "../../../model/useNow";
import { sideBySide, weekGridWidth } from "../../../today/todayLayout";
import { systemFace, type WorldFonts } from "../world/fonts";
import { worldInk } from "../world/ink";
import type { Measure } from "../world/names";
import { worldPaints } from "../world/paints";
import { roadArt } from "../world/recordRoad";
import type { Road } from "../world/roadModel";
import { townHigh } from "../world/scenery";

/** The latest hour the week's axis has to hold: two digits, as every evening's. */
const EVENING = 20;
/** How much of the town's height its roofs take, without the church's spire. */
const ROOFS = 0.66;

/** Made when it is first asked for. */
function later<T>(make: () => T): () => T {
  let made: { it: T } | null = null;
  return () => (made ??= { it: make() }).it;
}

/** The ground's colours and faces, and the measures it shares with Heute's week, so that the week can come down on it. */
export function useLook() {
  const theme = useTheme();
  const serif = useTypeface(vollkorn);
  const fonts = useCallback<WorldFonts>(
    (face, size) => {
      if (face === "display" && serif) return Skia.Font(serif, size);
      const fontWeight = face === "display" ? "500" : face === "bold" ? "600" : "400";
      return matchFont({ fontFamily: systemFace(Platform.OS), fontSize: size, fontWeight });
    },
    [serif],
  );
  const { width, margin, pad, regular } = useLayout();
  const { height, fontScale } = useWindowDimensions();
  const { now, ms } = useNow();
  return useMemo(() => {
    const ink = worldInk(theme);
    const at = { ms, month: Number(now.date.slice(5, 7)), minute: now.minute };
    // Only once the mark stands on the screen: painting the town takes a moment, and the splash would stand that much longer.
    const paints = later(() =>
      worldPaints(Skia, ink, fonts, { width, height, density: Math.min(3, PixelRatio.get()), ...at }),
    );
    const wide = (font: ReturnType<WorldFonts>) => (text: string) =>
      font.getGlyphWidths(font.getGlyphIDs(text)).reduce((sum, one) => sum + one, 0);
    const measure = later((): Measure => {
      const { name, small, fine, degree, meta } = paints().row;
      return { name: wide(name), small: wide(small), fine: wide(fine), degree: wide(degree), meta: wide(meta) };
    });
    const grow = textScale("small", fontScale);
    const grid = weekGridWidth({ width, margin, pad, gap: SPACE.m, landscape: sideBySide(width) });
    const column = (grid - hourAxis(EVENING, !regular, grow).width) / 5;
    return {
      /** The faces are loaded: what is made from now on needn't be made again. */
      ready: serif !== null,
      paints,
      measure,
      roofs: townHigh({ width, height }) * ROOFS,
      column,
      hour: hourAtSize(regular ? 44 : 38, grow),
      codes: regular,
      art: (road: Road, how?: Parameters<typeof roadArt>[4]) =>
        roadArt(Skia, road, { ink, fonts, paints: paints() }, column, how),
      /** Changes with the look: what lies on the road is made anew. */
      key: `${theme.scheme} ${width} ${height} ${fontScale}`,
    };
    // The light is the first moment's: the sun doesn't move while the student answers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme, fonts, serif, width, height, margin, pad, regular, fontScale]);
}

export type Look = ReturnType<typeof useLook>;
