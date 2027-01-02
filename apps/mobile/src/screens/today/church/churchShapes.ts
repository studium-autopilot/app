/** The Stiftskirche as far as it is built, as plain shapes: whoever draws them needs no geometry. */
import { RIVER } from "../../../ui/tokens";
import type { Light } from "../scene/light";
import { dot, n } from "../scene/pen";
import { roofOf } from "../hill/landShapes";
import { chisel, type SceneFrame, type Shape } from "../scene/drawing";
import type { ChurchFacts } from "./churchFrame";
import { isBuilt, STONES, toneOf, wallOf, type Part, type Stone } from "./stones";
import { yardShapes } from "./yardShapes";

const CHOIR_WINDOWS = [12, 24, 36];
const NAVE_WINDOWS = Array.from({ length: 6 }, (_, i) => 49 + i * 12.2);
const DORMERS = [56, 71, 86, 101];

/** The three sandstones in this light. */
export const stonePaints = (light: Light): readonly string[] =>
  [RIVER.church, RIVER.stoneLight, RIVER.stone].map((colour, i) => light.paint(colour, 0.06 + i * 0.03));

export function churchShapes(frame: SceneFrame, light: Light, facts: ChurchFacts): readonly Shape[] {
  const { laid, minute, month } = facts;
  const { s } = frame;
  const { X, Y, at, line, poly, rect } = chisel(frame);
  const shapes: Shape[] = [];
  const add = (key: string, d: string, more: Omit<Shape, "key" | "d">) => {
    if (d) shapes.push({ key, d, ...more });
  };
  const built = (part: Part) => isBuilt(part, laid);
  const wall = (part: Part) => wallOf(part, laid);
  const glass = light.dark ? RIVER.glow : light.paint(RIVER.nearBark, 0.12);
  const edge = light.paint(RIVER.stoneLight, 0.02);
  const yard = yardShapes(frame, light, facts);

  // What is still to come stands in the air as the master builder's drawing.
  if (!built("spire")) {
    const plan = [
      built("choir") ? "" : line([8, 0], [8, 32], [19, 57], [46, 57]),
      built("nave") ? "" : line([46, 0], [46, 58], [120, 58], [120, 0]) + line([46, 32], [120, 32]),
      built("tower") ? "" : line([120, 0], [120, 72], [148, 72], [148, 0]),
      line([123, 72], [123, 82], [134, 119], [145, 82], [145, 72]) + line([123, 82], [145, 82]),
    ].join("");
    add("plan", plan, { stroke: light.ink, width: 0.8 * s, dash: `${n(2.4 * s)} ${n(2 * s)}`, opacity: 0.42 });
  }
  shapes.push(...yard.behind);

  // The mortar first, then every stone in one of three sandstones.
  const tones = stonePaints(light);
  const masonry = (key: string, parts: readonly Part[]) => {
    const own = STONES.slice(0, laid).filter((stone) => parts.includes(stone.part));
    const joined = (stones: readonly Stone[], gap: number) =>
      stones.map((o) => rect(o.x + gap, o.h + gap, o.w - 2 * gap, o.tall - 2 * gap)).join("");
    add(`${key}Mortar`, joined(own, 0), { fill: light.paint(RIVER.stoneDark, 0.2) });
    tones.forEach((fill, tone) => {
      const toned = own.filter((stone) => toneOf(stone) === tone);
      add(`${key}${tone}`, joined(toned, 0.25), { fill });
    });
  };

  /** A pointed window as far as its wall stands. */
  const lancet = (x: number, w: number, from: number, to: number, stands: number): string => {
    if (stands <= from) return "";
    if (stands < to) return rect(x, from, w, stands - from);
    return `M${at(x, from)}L${at(x, to - w)}Q${at(x, to - w * 0.35)} ${at(x + w / 2, to)}Q${at(x + w, to - w * 0.35)} ${at(x + w, to - w)}L${at(x + w, from)}Z`;
  };
  const mullions = (xs: readonly number[], w: number, stands: number) =>
    stands > 8 ? xs.map((x) => line([x + w / 2, 8], [x + w / 2, Math.min(stands, 25)])).join("") : "";
  const buttresses = (xs: readonly number[], stands: number) =>
    stands <= 0
      ? ""
      : xs
          .map((x) =>
            stands < 27 ? rect(x, 0, 2.8, stands) : poly([x, 0], [x, 24], [x + 1.4, 28.5], [x + 2.8, 24], [x + 2.8, 0]),
          )
          .join("");

  masonry("low", ["choir", "nave"]);
  add(
    "glass",
    CHOIR_WINDOWS.map((x) => lancet(x, 6, 8, 28, wall("choir"))).join("") +
      NAVE_WINDOWS.map((x) => lancet(x, 6.6, 8, 28, wall("nave"))).join(""),
    { fill: glass, stroke: edge, width: 0.9 * s },
  );
  add("mullions", mullions(CHOIR_WINDOWS, 6, wall("choir")) + mullions(NAVE_WINDOWS, 6.6, wall("nave")), {
    stroke: edge,
    width: 0.7 * s,
  });
  add(
    "buttresses",
    buttresses([7.4, 19.4, 31.4, 43.4], wall("choir")) + buttresses([56.6, 68.8, 81, 93.2, 105.4, 116.6], wall("nave")),
    { fill: edge, stroke: light.paint(RIVER.stoneDark, 0.1), width: 0.4 * s },
  );

  const roof = { fill: light.paint(roofOf(RIVER.churchRoof, month), 0.06) };
  const tiles = { stroke: light.paint(RIVER.castleRoof, 0.3), width: 0.5 * s, opacity: 0.6 };
  if (built("choir")) {
    add("choirRoof", poly([5.6, 31.4], [19, 57], [47, 57], [47, 31.4]), roof);
    add("choirTiles", [37, 42.5, 48, 53].map((h) => line([9 + (h - 31.4) * 0.52, h], [47, h])).join(""), tiles);
    add("choirCross", line([19, 57], [19, 62.5]) + line([17.4, 60.6], [20.6, 60.6]), {
      stroke: light.paint(RIVER.iron, 0.1),
      width: 0.8 * s,
    });
  }
  if (built("nave")) {
    add("naveRoof", poly([45.4, 31.4], [46.4, 58.6], [120, 58.6], [120, 31.4]), roof);
    add("naveTiles", [37, 42.5, 48, 53].map((h) => line([46, h], [120, h])).join(""), tiles);
    add("dormers", DORMERS.map((x) => poly([x, 41], [x, 45], [x + 2.6, 49], [x + 5.2, 45], [x + 5.2, 41])).join(""), {
      fill: light.paint(RIVER.church, 0.08),
    });
    add("hatches", DORMERS.map((x) => rect(x + 1.6, 41.6, 2, 3)).join(""), { fill: glass });
  }

  masonry("high", ["tower", "belfry"]);
  const tower = wall("tower");
  if (tower > 0) {
    add("towerEdges", rect(119.4, 0, 3, tower) + rect(145.6, 0, 3, tower), { fill: edge });
    add("towerShade", rect(142, 0, 6.6, tower), { fill: light.shade, opacity: 0.14 });
  }
  add("towerGlass", lancet(130, 8, 12, 36, tower) + lancet(126.5, 5, 54, 67, tower) + lancet(136.5, 5, 54, 67, tower), {
    fill: glass,
    stroke: edge,
    width: 0.9 * s,
  });
  if (tower >= 52) {
    const [cx, cy, r] = [X(134), Y(45), 4.6 * s];
    add("clock", dot(cx, cy, r), {
      fill: light.dark ? RIVER.lamp : light.paint(RIVER.clock),
      stroke: light.paint(RIVER.iron, 0.1),
      width: 0.7 * s,
    });
    const hand = (turns: number, long: number) =>
      `M${n(cx)} ${n(cy)}L${n(cx + Math.sin(turns * 2 * Math.PI) * long)} ${n(cy - Math.cos(turns * 2 * Math.PI) * long)}`;
    add("hands", hand(minute / 720, r * 0.5) + hand((minute % 60) / 60, r * 0.8), {
      stroke: RIVER.iron,
      width: 0.8 * s,
    });
  }
  if (built("tower")) {
    const rail = Array.from({ length: 11 }, (_, i) => rect(119 + i * 2.95, 72.6, 1, 2.6)).join("");
    add("gallery", rect(118.4, 71, 31.2, 1.8) + rail + rect(118.6, 75, 30.8, 0.9), {
      fill: light.paint(RIVER.quayEdge, 0.05),
    });
  }
  if (built("belfry"))
    add("belfryGlass", [126, 132, 138].map((x) => lancet(x, 3.6, 76, 81.4, 82)).join(""), { fill: glass });
  if (built("spire")) {
    add("spire", `M${at(121.6, 81.8)}Q${at(131, 90)} ${at(134, 117)}Q${at(137, 90)} ${at(146.4, 81.8)}Z`, {
      fill: light.paint(RIVER.spire, 0.05),
    });
    add("vane", line([134, 116], [134, 123]) + line([134, 121.4], [139, 121.4]), {
      stroke: light.paint(RIVER.straw),
      width: s,
    });
  }
  // The last stone is laid: bunting from the tower to the choir.
  if (built("spire")) {
    const flags = Array.from({ length: 17 }, (_, i) => {
      const t = (i + 0.5) / 17;
      return { x: 119 - t * 100, h: 71 - t * 9 - Math.sin(t * Math.PI) * 9, i };
    });
    add("string", `M${at(119, 71)}${flags.map(({ x, h }) => `L${at(x, h)}`).join("")}L${at(19, 62)}`, {
      stroke: light.paint(RIVER.iron, 0.2),
      width: 0.5 * s,
    });
    [RIVER.deadline, RIVER.exam, RIVER.coats[1]].forEach((colour, k) =>
      add(
        `bunting${k}`,
        flags
          .filter(({ i }) => i % 3 === k)
          .map(({ x, h }) => poly([x - 1.9, h], [x + 1.9, h], [x, h - 4.4]))
          .join(""),
        { fill: light.dark ? light.paint(colour, 0.12) : colour },
      ),
    );
  }
  shapes.push(...yard.before);
  return shapes;
}
