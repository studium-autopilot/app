/** What Heute's pictures are made of: paths in a measure of their own, some of which move. */
import { box, n } from "./pen";

/** What moves about its point (`Layers` says how); `mirrored`, the other way round. */
export interface Move {
  kind: "rope" | "arm" | "flag" | "birds" | "pen" | "steam" | "breath";
  x: number;
  y: number;
  mirrored?: boolean;
}

/** One path of a drawing. */
export interface Shape {
  key: string;
  d: string;
  fill?: string;
  stroke?: string;
  width?: number;
  dash?: string;
  opacity?: number;
  move?: Move;
}

/** Parts of one thing move as one; a second thing of its kind has another point. */
const alike = (a?: Move, b?: Move) =>
  a?.kind === b?.kind && a?.x === b?.x && a?.y === b?.y && a?.mirrored === b?.mirrored;

/** The shapes in their order, parted wherever one moves: each part is a layer of its own. */
export function layersOf(shapes: readonly Shape[]): readonly { move?: Move; shapes: readonly Shape[] }[] {
  const layers: { move?: Move; shapes: Shape[] }[] = [];
  for (const shape of shapes) {
    const last = layers[layers.length - 1];
    if (last && alike(last.move, shape.move)) last.shapes.push(shape);
    else layers.push({ move: shape.move, shapes: [shape] });
  }
  return layers;
}

export interface SceneFrame {
  width: number;
  height: number;
  /** One unit of the drawing. */
  s: number;
  /** The line its heights count from. */
  ground: number;
  /** Where its lengths count from: a wider picture has room before it. */
  left: number;
}

export type Point = readonly [x: number, h: number];

/** Paths in the drawing's measure: `x` from its left end, `h` over its ground. */
export function chisel({ s, ground, left }: SceneFrame) {
  const X = (x: number) => left + x * s;
  const Y = (h: number) => ground - h * s;
  const at = (x: number, h: number) => `${n(X(x))} ${n(Y(h))}`;
  const line = (...points: Point[]) => `M${points.map(([x, h]) => at(x, h)).join("L")}`;
  return {
    X,
    Y,
    at,
    line,
    poly: (...points: Point[]) => `${line(...points)}Z`,
    rect: (x: number, h: number, w: number, tall: number) => box(X(x), Y(h + tall), w * s, tall * s),
  };
}
