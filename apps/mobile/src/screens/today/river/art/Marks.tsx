import { Circle, Ellipse, Path } from "react-native-svg";
import type { Light } from "../../scene/light";
import { n } from "../../scene/pen";
import { RIVER } from "../../../../ui/tokens";

export type FlagKind = "deadline" | "exam";

/** A flag's cloth from the top of its pole: a pennant for a deadline, a banner with a swallowtail for an exam. */
export function clothPath(kind: FlagKind, k: number): string {
  return kind === "exam"
    ? `M0 0H${n(11 * k)}L${n(8.6 * k)} ${n(3.7 * k)}L${n(11 * k)} ${n(7.4 * k)}H0Z`
    : `M0 0L${n(11 * k)} ${n(3.6 * k)}L0 ${n(7.2 * k)}Z`;
}

/** How high a flag's pole stands over its foot. */
export const poleOf = (k: number): number => 19 * k;

export function Pole({
  x,
  y,
  k,
  rise = 1,
  s,
  light,
  afloat,
}: {
  x: number;
  y: number;
  k: number;
  /** The pole's share of its full height. */
  rise?: number;
  s: number;
  light: Light;
  afloat: boolean;
}) {
  return (
    <>
      {afloat ? <Ellipse cx={n(x)} cy={n(y)} rx={n(3 * s)} ry={n(0.9 * s)} fill={RIVER.snow} opacity={0.35} /> : null}
      <Path
        d={`M${n(x)} ${n(y)}v${n(-poleOf(k) * rise)}`}
        stroke={light.dark ? RIVER.ironNight : RIVER.iron}
        strokeWidth={n(1.1 * s)}
        strokeLinecap="round"
      />
      <Circle cx={n(x)} cy={n(y - poleOf(k) * rise - 0.6 * s)} r={n(0.9 * s)} fill={RIVER.straw} />
    </>
  );
}

export function Flag({
  kind,
  x,
  y,
  k,
  rise,
  s,
  light,
  afloat,
}: {
  kind: FlagKind;
  x: number;
  y: number;
  k: number;
  rise: number;
  s: number;
  light: Light;
  afloat: boolean;
}) {
  return (
    <>
      <Pole x={x} y={y} k={k} rise={rise} s={s} light={light} afloat={afloat} />
      <Path
        transform={`translate(${n(x)} ${n(y - poleOf(k) * rise)})`}
        d={clothPath(kind, k)}
        fill={RIVER[kind]}
        stroke={RIVER.flagEdge}
        strokeWidth={n(0.7 * s)}
        strokeLinejoin="round"
      />
    </>
  );
}

/** An exam the student wrote: where its flag stood a paper lantern floats, and in the dark it burns. */
export function WrittenLantern({ x, y, s, light }: { x: number; y: number; s: number; light: Light }) {
  return (
    <>
      <Circle cx={n(x)} cy={n(y - 4 * s)} r={n(9 * s)} fill={RIVER.glow} opacity={light.dark ? 0.26 : 0.12} />
      <Ellipse cx={n(x)} cy={n(y + 0.6 * s)} rx={n(4.4 * s)} ry={n(1.1 * s)} fill={RIVER.shadow} opacity={0.22} />
      <Path
        d={`M${n(x - 3.4 * s)} ${n(y)}l${n(0.7 * s)} ${n(-6.6 * s)}h${n(5.4 * s)}l${n(0.7 * s)} ${n(6.6 * s)}Z`}
        fill={RIVER.ember}
      />
      <Path
        d={`M${n(x - 1.6 * s)} ${n(y - 0.8 * s)}q${n(-0.6 * s)} ${n(-3 * s)} ${n(1.6 * s)} ${n(-4.8 * s)}q${n(2.2 * s)} ${n(1.8 * s)} ${n(1.6 * s)} ${n(4.8 * s)}Z`}
        fill={RIVER.lamp}
      />
    </>
  );
}

/** Two swans near the bank. */
export function Swans({ x, y, s, light }: { x: number; y: number; s: number; light: Light }) {
  return (
    <>
      {[
        [0, 0, 1],
        [13, 3.4, 0.84],
      ].map(([dx = 0, dy = 0, k = 1]) => {
        const u = s * k;
        const at = (px: number, py: number) => `${n(x + dx * s + px * u)} ${n(y + dy * s + py * u)}`;
        return (
          <Path
            key={dx}
            d={`M${at(-5, -1.4)}Q${at(-1.4, 2.2)} ${at(3, 0.6)}Q${at(5.6, -2)} ${at(6.6, -4)}Q${at(3, -3.6)} ${at(1, -3)}Q${at(-2.6, -2.2)} ${at(-3, -3.4)}Q${at(-1.8, -6)} ${at(-3.2, -7.4)}Q${at(-5, -8.2)} ${at(-5.8, -6.8)}L${at(-7.4, -6)}L${at(-5.6, -5.8)}Q${at(-4.2, -6)} ${at(-4.8, -4.2)}Q${at(-6, -2.4)} ${at(-5, -1.4)}Z`}
            fill={light.paint(RIVER.swan)}
          />
        );
      })}
    </>
  );
}

/** Students on the Neckarmauer: the warm months' afternoons and evenings. */
export function WallSitters({ x, base, s, light }: { x: number; base: number; s: number; light: Light }) {
  return (
    <>
      {[0, 6.4, 15, 20.6, 34].map((dx, i) => {
        const px = x + dx * s;
        return (
          <Path
            key={dx}
            d={`M${n(px - 1.7 * s)} ${n(base + 0.4 * s)}v${n(-3 * s)}q0 ${n(-2 * s)} ${n(1.7 * s)} ${n(-2 * s)}t${n(1.7 * s)} ${n(2 * s)}v${n(3 * s)}l${n(0.5 * s)} ${n(3.6 * s)}h${n(-1.1 * s)}l${n(-0.6 * s)} ${n(-3 * s)}l${n(-0.6 * s)} ${n(3 * s)}h${n(-1.1 * s)}Z`}
            fill={light.paint(RIVER.coats[i % RIVER.coats.length] ?? RIVER.coats[0])}
          />
        );
      })}
      {[0, 6.4, 15, 20.6, 34].map((dx, i) => (
        <Circle
          key={dx}
          cx={n(x + dx * s)}
          cy={n(base - 6 * s)}
          r={n(1.5 * s)}
          fill={light.paint(RIVER.skin[i % RIVER.skin.length] ?? RIVER.skin[0])}
        />
      ))}
    </>
  );
}
