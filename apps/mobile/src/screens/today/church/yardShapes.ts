/** The building site round the Stiftskirche: the crane, the scaffold with its mason, the square, and the blocks that wait. */
import { RIVER } from "../../../ui/tokens";
import type { Light } from "../scene/light";
import { box, dot, n } from "../scene/pen";
import { chisel, type SceneFrame, type Shape } from "../scene/drawing";
import type { ChurchFacts } from "./churchFrame";
import { isTall, PARTS, STONES, wallOf, type Stone } from "./stones";

/** Where the waiting blocks lie, in the order they came. */
const PILE = [
  [155, 0],
  [164, 0],
  [173, 0],
  [159.5, 5.4],
  [168.5, 5.4],
  [164, 10.8],
] as const;

export function yardShapes(
  frame: SceneFrame,
  light: Light,
  { laid, waiting }: ChurchFacts,
): { behind: readonly Shape[]; before: readonly Shape[] } {
  const next = STONES[laid];
  return {
    behind: next ? crane(frame, light, next, wallOf(next.part, laid)) : [],
    before: [
      ...(next ? scaffold(frame, light, next, wallOf(next.part, laid)) : []),
      ...square(frame, light),
      ...pile(frame, light, waiting),
    ],
  };
}

/** It stands behind the wall it serves, on its treadwheel; on the tower it rides on top. */
function crane(frame: SceneFrame, light: Light, next: Stone, stands: number): readonly Shape[] {
  const { s } = frame;
  const { X, Y, line, rect } = chisel(frame);
  const tall = isTall(next.part);
  const middle = next.x + next.w / 2;
  const mast = tall ? 143 : Math.min(middle + 25, 146);
  const foot = tall ? stands : 0;
  const top = tall ? stands + 21 : 47;
  const hook = tall ? 126 : middle;
  const load = tall ? stands + 9 : Math.max(stands + 12, 18);
  const wood = light.paint(RIVER.pole, 0.02);
  const move = { kind: "rope", x: X(hook), y: Y(top + 4) } as const;
  return [
    {
      key: "mast",
      d: line([mast, foot], [mast, top]) + line([mast + 7, foot], [mast, foot + (top - foot) * 0.6]),
      stroke: light.paint(RIVER.hull, 0.05),
      width: 1.7 * s,
    },
    {
      key: "jib",
      d: line([mast + 7, top - 3], [hook, top + 4]) + line([mast, top - 9], [mast + (hook - mast) * 0.55, top + 1.5]),
      stroke: wood,
      width: 1.5 * s,
    },
    ...(tall
      ? []
      : [
          {
            key: "wheel",
            d: dot(X(mast), Y(6), 5.4 * s) + line([mast - 5, 6], [mast + 5, 6]) + line([mast, 1], [mast, 11]),
            stroke: wood,
            width: 1.1 * s,
          },
        ]),
    { key: "rope", d: line([hook, top + 4], [hook, load + 4]), stroke: light.paint(RIVER.iron), width: 0.6 * s, move },
    { key: "load", d: rect(hook - 3.6, load, 7.2, 4), fill: light.paint(RIVER.stoneLight), move },
  ];
}

/** Poles, planks and a ladder round the wall in work, and the mason on them. */
function scaffold(frame: SceneFrame, light: Light, next: Stone, stands: number): readonly Shape[] {
  const { s } = frame;
  const { X, Y, at, line } = chisel(frame);
  const { from, to } = PARTS[next.part];
  const tall = isTall(next.part);
  const [a, b] = tall ? [116.6, 151.4] : [Math.max(from - 2, next.x - 16), Math.min(to + 2, next.x + 24)];
  const top = stands + (tall ? 6 : 9);
  const foot = tall ? Math.max(0, stands - 22) : 0;
  const poles = tall ? [a, b] : Array.from({ length: Math.floor((b - a) / 10) + 1 }, (_, i) => a + i * 10);
  const end = poles[poles.length - 1] ?? b;
  const levels = Array.from({ length: Math.max(1, Math.floor((top - foot) / 10)) }, (_, i) => top - 6 - i * 10).filter(
    (h) => h > 1,
  );
  const stand = levels[0] ?? 0;
  const mx = tall ? 150.4 : Math.min(end - 4, Math.max(a + 5, next.x - 3));
  // He faces his wall: on the tower's scaffold it lies to his left.
  const reach = tall ? -1 : 1;
  const wood = light.paint(RIVER.pole, 0.02);
  const rungs = Array.from({ length: Math.floor(stand / 3) }, (_, i) =>
    line([a + 13.4 + i * 0.5, 2 + i * 3], [a + 16.6 + i * 0.5, 2 + i * 3]),
  ).join("");
  return [
    { key: "poles", d: poles.map((x) => line([x, foot], [x, top])).join(""), stroke: wood, width: 1.1 * s },
    ...(levels.length
      ? [
          {
            key: "planks",
            d: levels
              .map((h) =>
                tall ? line([a - 2, h], [a + 6, h]) + line([b - 6, h], [b + 2, h]) : line([a - 1.5, h], [end + 1.5, h]),
              )
              .join(""),
            stroke: light.paint(RIVER.hull, 0.05),
            width: 1.3 * s,
          },
        ]
      : []),
    ...(!tall && stand > 4
      ? [
          {
            key: "ladder",
            d: line([a + 13, 0], [a + 16, stand + 4]) + line([a + 16, 0], [a + 19, stand + 4]) + rungs,
            stroke: wood,
            width: 0.7 * s,
          },
        ]
      : []),
    {
      key: "mason",
      d: `M${at(mx - 1.7, stand)}L${at(mx - 1.7, stand + 5)}Q${at(mx - 1.6, stand + 7.4)} ${at(mx, stand + 7.4)}T${at(mx + 1.7, stand + 5)}L${at(mx + 1.7, stand)}Z`,
      fill: light.paint(RIVER.coats[1]),
    },
    { key: "face", d: dot(X(mx), Y(stand + 9), 1.6 * s), fill: light.paint(RIVER.skin[1]) },
    {
      key: "cap",
      d: `M${at(mx - 1.9, stand + 9.5)}Q${at(mx, stand + 12.6)} ${at(mx + 1.9, stand + 9.5)}Z`,
      fill: light.paint(RIVER.coats[0]),
    },
    {
      key: "arm",
      d:
        line([mx + 0.8 * reach, stand + 6.2], [mx + 4 * reach, stand + 7.4], [mx + 4 * reach, stand + 9.4]) +
        line([mx + 2.8 * reach, stand + 9.4], [mx + 5.2 * reach, stand + 9.4]),
      stroke: light.paint(RIVER.nearBark),
      width: s,
      move: { kind: "arm", x: X(mx + 0.8 * reach), y: Y(stand + 6.2), mirrored: tall },
    },
  ];
}

function square({ width, height, ground, s }: SceneFrame, light: Light): readonly Shape[] {
  const cobbles = Array.from({ length: Math.ceil(width / (8 * s)) }, (_, i) =>
    box(i * 8 * s + (i % 2) * 3 * s, ground + (4.4 + (i % 3) * 2.7) * s, 4.4 * s, 0.6 * s),
  );
  return [
    { key: "square", d: box(0, ground, width, height - ground), fill: light.paint(RIVER.quay, 0.05) },
    { key: "kerb", d: box(0, ground, width, 1.6 * s), fill: light.paint(RIVER.quayEdge, 0.05) },
    { key: "cobbles", d: cobbles.join(""), fill: light.shade, opacity: 0.24 },
  ];
}

/** A hewn block with its mason's mark for every module of the semester. */
function pile(frame: SceneFrame, light: Light, waiting: number): readonly Shape[] {
  const spots = PILE.slice(0, waiting);
  if (!spots.length) return [];
  const { line, rect } = chisel(frame);
  const stroke = light.paint(RIVER.stoneDark);
  const width = n(0.6 * frame.s);
  return [
    {
      key: "pile",
      d: spots.map(([x, h]) => rect(x, h, 8.4, 5)).join(""),
      fill: light.paint(RIVER.stoneLight),
      stroke,
      width,
    },
    {
      key: "marks",
      d: spots.map(([x, h]) => line([x + 3, h + 1.6], [x + 4.2, h + 3.4], [x + 5.4, h + 1.6])).join(""),
      stroke,
      width,
    },
  ];
}
