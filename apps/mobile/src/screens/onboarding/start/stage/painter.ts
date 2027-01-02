import type { SkCanvas, Skia as SkiaApi } from "@shopify/react-native-skia";
import { themeFor } from "../../../../ui/tokens";
import type { RoadArt } from "../world/art";
import { drawGround } from "../world/drawGround";
import type { WorldFonts } from "../world/fonts";
import { worldInk } from "../world/ink";
import type { NameList } from "../world/names";
import { worldPaints } from "../world/paints";
import { roadArt } from "../world/recordRoad";
import type { SentFrame, StageLook, ToStage } from "./messages";

/** The worker's side of the ground: keeps what the page has sent, and draws a frame of it with the phones' own code. */
export function painterOf(api: typeof SkiaApi, fonts: WorldFonts, density: number) {
  const roads = new Map<number, RoadArt>();
  /** Only the newest: the one before it is never drawn again. */
  let list: { id: number; list: NameList } | null = null;
  let look: { ink: ReturnType<typeof worldInk>; fonts: WorldFonts; paints: ReturnType<typeof worldPaints> } | null =
    null;
  return {
    look: ({ colours, ...at }: StageLook) => {
      const ink = worldInk(themeFor(colours));
      look = { ink, fonts, paints: worldPaints(api, ink, fonts, { ...at, density }) };
    },
    road: ({ id, road, column, how }: Extract<ToStage, { kind: "road" }>) => {
      if (look) roads.set(id, roadArt(api, road, look, column, how));
    },
    list: (id: number, next: NameList) => void (list = { id, list: next }),
    draw: (canvas: SkCanvas, frame: SentFrame) => {
      if (!look) return;
      const lanes = frame.lanes.flatMap(({ road, ...lane }) => {
        const art = roads.get(road);
        return art ? [{ ...lane, art }] : [];
      });
      const view = { ...frame.view, list: list?.id === frame.list ? list.list : null };
      drawGround(canvas, look.paints, { view, lanes, sunk: frame.sunk, act: frame.act });
    },
  };
}

export type Painter = ReturnType<typeof painterOf>;
