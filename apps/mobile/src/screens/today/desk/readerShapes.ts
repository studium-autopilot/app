/** The student from the hill, over a book on the Neckar wall. */
import { mix, RIVER } from "../../../ui/tokens";
import { chisel, type SceneFrame, type Shape } from "../scene/drawing";
import { inside, type Light } from "../scene/light";
import { dot, n } from "../scene/pen";

export function openBookShapes(frame: SceneFrame, light: Light): readonly Shape[] {
  const { s } = frame;
  const { at, line } = chisel(frame);
  return [
    {
      key: "cover",
      d: `M${at(97.4, 0)}L${at(98, 1.2)}H${n(chisel(frame).X(126))}L${at(126.6, 0)}Z`,
      fill: inside(light, RIVER.coats[3], 0.5),
    },
    {
      key: "pages",
      d: `M${at(98.6, 1)}Q${at(104, 5.4)} ${at(112, 2)}Q${at(120, 5.4)} ${at(125.4, 1)}Z`,
      fill: inside(light, RIVER.flagEdge, 0.7),
    },
    { key: "fold", d: line([112, 0.8], [112, 2]), stroke: inside(light, RIVER.stoneDark, 0.4), width: 0.6 * s },
  ];
}

/** They are bent over the book, or leaning back. */
export function studentShapes(frame: SceneFrame, light: Light, working: boolean): readonly Shape[] {
  const { s } = frame;
  const { X, Y, at, line, rect } = chisel(frame);
  const back = working ? 0 : 3.4;
  const [hx, hh] = working ? [128.6, 28.6] : [133.4, 30];
  const coat = inside(light, RIVER.coats[0], 0.5);
  const skin = inside(light, RIVER.skin[1], 0.6);
  const hair = inside(light, RIVER.hull, 0.45);
  const eye = working ? [hx - 3.2, hh - 0.6] : [hx - 3.4, hh + 0.6];
  return [
    { key: "chair", d: rect(147.4, -4, 2.2, 27) + rect(142, 17, 7, 4), fill: inside(light, RIVER.hull, 0.3) },
    {
      key: "torso",
      d: `M${at(128.6 + back, -2)}L${at(128.4 + back, 13)}Q${at(128.4 + back, 22.4)} ${at(134.6 + back, 22.4)}Q${at(144.4 + back * 0.6, 21.4)} ${at(145 + back * 0.4, 8)}L${at(145, -2)}Z`,
      fill: coat,
    },
    { key: "neck", d: line([hx + 2, hh - 2], [134.4 + back, 21.4]), stroke: skin, width: 4 * s },
    {
      key: "collar",
      d: line([130.6 + back, 21.2], [137.2 + back, 22]),
      stroke: inside(light, RIVER.coats[2], 0.5),
      width: 2 * s,
    },
    { key: "head", d: dot(X(hx), Y(hh), 5.6 * s), fill: skin },
    { key: "nose", d: dot(X(hx - 5.5), Y(hh - 0.9), 1.1 * s), fill: skin },
    {
      key: "eye",
      d: working
        ? line([eye[0] ?? 0, eye[1] ?? 0], [(eye[0] ?? 0) - 1.4, (eye[1] ?? 0) - 0.3])
        : `M${at(hx - 4.4, hh + 0.4)}Q${at(hx - 3.6, hh + 1.5)} ${at(hx - 2.8, hh + 0.4)}`,
      stroke: inside(light, RIVER.iron, 0.4),
      width: 0.8 * s,
    },
    ...(working
      ? []
      : [
          {
            key: "smile",
            d: `M${at(hx - 4.4, hh - 2.2)}Q${at(hx - 3.2, hh - 3.4)} ${at(hx - 1.8, hh - 2.6)}`,
            stroke: inside(light, RIVER.iron, 0.4),
            width: 0.7 * s,
          },
        ]),
    {
      key: "hair",
      d: `M${at(hx - 4.6, hh + 2.6)}Q${at(hx - 3.6, hh + 7.6)} ${at(hx + 1.4, hh + 6.8)}Q${at(hx + 7.4, hh + 5.6)} ${at(hx + 6, hh - 1.6)}Q${at(hx + 5, hh - 5)} ${at(hx + 2.4, hh - 4.4)}Q${at(hx + 3, hh + 0.6)} ${at(hx + 0.6, hh + 2)}Q${at(hx - 1.6, hh + 3)} ${at(hx - 4.6, hh + 2.6)}Z`,
      fill: hair,
    },
    { key: "bun", d: dot(X(hx + 6.4), Y(hh + 4.4), 2.6 * s), fill: hair },
  ];
}

/** The arm over the book: the pen moves along the page, or the hand holds the tea. */
export function armShapes(frame: SceneFrame, light: Light, working: boolean): readonly Shape[] {
  const { s } = frame;
  const { X, Y, at, line, rect } = chisel(frame);
  const coat = inside(light, mix(RIVER.coats[0], RIVER.shadow, 0.9), 0.5);
  const skin = inside(light, RIVER.skin[1], 0.6);
  if (working) {
    const move = { kind: "pen", x: X(133), y: Y(16) } as const;
    return [
      {
        key: "pen",
        d: line([116.4, 3.2], [119.6, 9.4]),
        stroke: inside(light, RIVER.shutters[2], 0.5),
        width: 1.1 * s,
        move,
      },
      { key: "hand", d: dot(X(118.6), Y(5), 2 * s), fill: skin, move },
      { key: "sleeve", d: line([134.4, 16], [129.4, 4.4], [120.4, 4.6]), stroke: coat, width: 5 * s, move },
    ];
  }
  return [
    { key: "mug", d: rect(113, 12, 7, 7.6), fill: inside(light, RIVER.flagEdge, 0.6) },
    {
      key: "mugEar",
      d: `M${at(113, 17.6)}Q${at(109.6, 17.4)} ${at(110, 15.4)}T${at(113, 13.6)}`,
      stroke: inside(light, RIVER.flagEdge, 0.6),
      width: 1.2 * s,
    },
    { key: "mugBand", d: rect(113, 14.4, 7, 1.6), fill: inside(light, RIVER.coats[1], 0.5) },
    {
      key: "steam",
      d: `M${at(115.4, 22)}q${n(-1.8 * s)} ${n(-3 * s)} 0 ${n(-5 * s)}t0 ${n(-5 * s)}M${at(118, 22)}q${n(1.8 * s)} ${n(-3 * s)} 0 ${n(-4.6 * s)}t0 ${n(-4.6 * s)}`,
      stroke: RIVER.snow,
      width: 0.9 * s,
      opacity: 0.6,
      move: { kind: "steam", x: X(116.6), y: Y(22) },
    },
    { key: "sleeve", d: line([138, 16.6], [131, 7], [122.6, 14]), stroke: coat, width: 5 * s },
    { key: "hand", d: dot(X(121), Y(15), 2.2 * s), fill: skin },
  ];
}
