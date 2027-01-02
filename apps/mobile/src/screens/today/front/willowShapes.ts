/** The willows over the wall at the foot of the front. */
import { FRONT, mix, RIVER } from "../../../ui/tokens";
import { seasonOf } from "../hill/landShapes";
import { chisel, type SceneFrame, type Shape } from "../scene/drawing";
import type { Light } from "../scene/light";
import { steady } from "../scene/pen";
import { facade } from "./frontShapes";

/** A weeping willow whose twigs hang over the wall to the water; bare and golden in winter. */
export function willowShapes(
  frame: SceneFrame,
  light: Light,
  month: number,
  key: string,
  [x, tall, half]: readonly [x: number, tall: number, half: number],
): readonly Shape[] {
  const { s } = frame;
  const { at, line } = chisel(frame);
  const { paint, snow } = seasonOf(month);
  const bare = paint.leaf <= 0.3;
  const autumn = month >= 9 && month <= 11;
  const tint = (colour: string) =>
    facade(light, bare ? FRONT.willowBare : autumn ? mix(FRONT.willowBare, colour, 0.5) : colour);
  // Strands from the crown down, each a little longer or shorter than the next.
  const count = Math.round(half * 1.5);
  const strands = Array.from({ length: count }, (_, i) => {
    const t = (i + 0.5) / count;
    const side = (t - 0.5) * 2;
    const from = tall * (0.97 - 0.34 * side * side) - steady(i, x + 1) * tall * 0.16;
    const to = -3 + steady(i, x + 2) * 7 + Math.abs(side) * 3.4;
    return { side, from, to, i };
  });
  const strand = ({ side, from, to }: (typeof strands)[number]) =>
    `M${at(x + side * half * 0.66, from)}Q${at(x + side * half * 1.02, from - 1.4)} ${at(x + side * half, to)}`;
  const trunk: Shape = {
    key: `${key}Trunk`,
    d:
      line([x - 1, 0], [x + 0.6, tall * 0.5], [x - half * 0.3, tall * 0.8]) +
      line([x + 0.6, tall * 0.5], [x + half * 0.34, tall * 0.82]),
    stroke: facade(light, RIVER.nearBark),
    width: 1.9 * s,
  };
  if (bare)
    return [
      trunk,
      {
        key: `${key}Twigs`,
        d: strands.map(strand).join(""),
        stroke: tint(FRONT.willow),
        width: 0.55 * s,
        opacity: 0.85,
      },
      ...(snow > 0.5
        ? [
            {
              key: `${key}Snow`,
              d: strands
                .filter(({ i }) => i % 4 === 0)
                .map(strand)
                .join(""),
              stroke: facade(light, RIVER.snow),
              width: 0.4 * s,
              opacity: 0.5,
            },
          ]
        : []),
    ];
  const veil = strands
    .map(({ side, to }, i) => {
      const next = strands[i + 1];
      const px = x + side * half;
      return next ? `L${at(px, to)}L${at(px + half / count, to + 3.4 + steady(i, 8) * 3)}` : `L${at(px, to)}`;
    })
    .join("");
  const crown = `M${at(x - half, 8)}C${at(x - half * 1.06, tall * 0.72)} ${at(x - half * 0.66, tall)} ${at(x, tall)}C${at(x + half * 0.66, tall)} ${at(x + half * 1.06, tall * 0.72)} ${at(x + half, 8)}`;
  return [
    trunk,
    {
      key: `${key}Veil`,
      d: `M${at(x - half, 8)}${veil}L${at(x + half, 8)}${crown.replace(/^M[^C]+/, `L${at(x - half, 8)}`)}Z`,
      fill: tint(FRONT.willow),
      opacity: 0.96,
    },
    {
      key: `${key}Lit`,
      d: strands
        .filter(({ i }) => i % 2 === 0)
        .map(strand)
        .join(""),
      stroke: tint(FRONT.willowLit),
      width: 0.9 * s,
      opacity: 0.75,
    },
    {
      key: `${key}Dark`,
      d: strands
        .filter(({ i }) => i % 3 === 1)
        .map(strand)
        .join(""),
      stroke: tint(FRONT.hedge),
      width: 0.6 * s,
      opacity: 0.55,
    },
  ];
}
