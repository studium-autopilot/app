/** The measure of the Stiftskirche's picture, and what its drawings are made of. */
import { box, n } from "../scene/pen";

/** What moves: the load on the crane's rope or the mason's arm, about its point; `mirrored`, he works to his left. */
export interface Move {
  kind: "rope" | "arm";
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

/** The shapes in their order, parted wherever one moves: each part is a layer of its own. */
export function layersOf(shapes: readonly Shape[]): readonly { move?: Move; shapes: readonly Shape[] }[] {
  const layers: { move?: Move; shapes: Shape[] }[] = [];
  for (const shape of shapes) {
    const last = layers[layers.length - 1];
    if (last && last.move?.kind === shape.move?.kind) last.shapes.push(shape);
    else layers.push({ move: shape.move, shapes: [shape] });
  }
  return layers;
}

export interface ChurchFrame {
  width: number;
  height: number;
  /** One unit of the church. */
  s: number;
  ground: number;
  /** Where the church begins. */
  left: number;
}

/** The church's width with the yard beside it, and its height with the ground and the sky over the vane. */
const SPAN = 187;
const RISE = 138;
/** Larger, the choir's cross would reach the words on an upright iPad. */
const LARGEST = 1.15;

export function churchFrame(width: number, height: number): ChurchFrame {
  // A page out of sight measures nothing, and the backdrop fills the width with houses of this size.
  const s = Math.max(0.2, Math.min(height / RISE, width / SPAN, LARGEST));
  return { width, height, s, ground: height - 13 * s, left: width - SPAN * s };
}

export type Point = readonly [x: number, h: number];

/** Paths in the church's measure. */
export function chisel({ s, ground, left }: ChurchFrame) {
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

export interface ChurchFacts {
  /** Stones laid (`laidStones`). */
  laid: number;
  /** The modules the student takes this semester: that many hewn blocks wait beside the church. */
  waiting: number;
  /** Minutes after midnight, for the clock. */
  minute: number;
}
