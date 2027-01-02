import { useEffect, useMemo, useState } from "react";
import vollkorn from "../../../../../assets/fonts/VollkornLF-Medium.ttf";
import { insideDesktopApp } from "../../../../native/desktopPlatform.web";
import { DISPLAY_FONT } from "../../../../ui/tokens";
import { openStage, type Stage } from "../stage/stage";
import { ROW_TYPE, type Typeface } from "../world/fonts";
import type { Measure } from "../world/names";
import type { RoadHow } from "../world/recordRoad";
import type { Road } from "../world/roadModel";
import { useMeasures } from "./useMeasures";

/** Windows' own face as the main process serves it (`apps/desktop/src/main/protocol.ts`): Skia draws with files, not with names. */
const SYSTEM = { bold: "/_system/segoe-ui-semibold.ttf", regular: "/_system/segoe-ui.ttf" };
/** The same faces as the page knows them, to measure with. */
const CSS: Readonly<Record<Typeface, string>> = {
  display: `"${DISPLAY_FONT}"`,
  bold: `"Segoe UI", sans-serif`,
  regular: `"Segoe UI", sans-serif`,
};

function facesHere(): Record<Typeface, string | null> {
  const at = (path: string) => new URL(path, location.href).href;
  // On the web an asset is its address.
  const display = at(vollkorn as unknown as string);
  return insideDesktopApp()
    ? { display, bold: at(SYSTEM.bold), regular: at(SYSTEM.regular) }
    : { display, bold: null, regular: null };
}

/** Widths as the page writes: nothing waits for the worker. */
function measureHere(): Measure {
  const pen = document.createElement("canvas").getContext("2d");
  const wide = (line: keyof typeof ROW_TYPE) => (text: string) => {
    const { face, size } = ROW_TYPE[line];
    if (!pen) return (text.length * size) / 2;
    pen.font = `${face === "bold" ? "600 " : ""}${size}px ${CSS[face]}`;
    return pen.measureText(text).width;
  };
  return {
    ...{ large: wide("large"), small: wide("small"), fine: wide("fine") },
    ...{ degree: wide("degree"), meta: wide("meta") },
  };
}

/** The ground's look where a worker draws it: what it is made of is sent there (`stage/`). */
export function useLook() {
  const measures = useMeasures();
  const [stages] = useState(() => {
    let open: Stage | null = null;
    return {
      /** Opened as the first road is laid, once the page stands. */
      now: (): Stage => (open ??= openStage(facesHere())),
      end: () => open?.end(),
    };
  });
  useEffect(() => () => stages.end(), [stages]);
  return useMemo(() => {
    const { theme, width, height, light, roofs, column, hour, codes, key } = measures;
    let told = false;
    let measure: Measure | null = null;
    return {
      ready: true,
      ...{ roofs, column, hour, codes, key },
      stage: stages.now,
      measure: () => (measure ??= measureHere()),
      art: (road: Road, how?: RoadHow) => {
        const stage = stages.now();
        if (!told) stage.look({ colours: theme.look, width, height, ...light });
        told = true;
        return stage.road(road, column, how);
      },
    };
    // The light is the first moment's: the sun doesn't move while the student answers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [measures.key, stages]);
}

export type Look = ReturnType<typeof useLook>;
