import { Circle, Ellipse, G, Path } from "react-native-svg";
import { RIVER } from "../../../../ui/tokens";
import type { Light } from "../../scene/light";
import { box, dot, n } from "../../scene/pen";
import { CargoShapes, takesSeat, type Cargo } from "./Cargo";

/** The Stocherkahn's length in units; its bow stands on the day shown. */
export const BOAT = { length: 41, above: 34, below: 12 } as const;

/** The pole's grip, which it swings around, from the bow and the waterline. */
export const GRIP = { x: -35, y: -14 } as const;

/** The pole, drawn apart from the boat because it swings. */
export function Pole({ s, light }: { s: number; light: Light }) {
  return (
    <Path
      d={`M${n((GRIP.x + 3) * s)} ${n(-31 * s)}L${n((GRIP.x - 4.4) * s)} ${n(9 * s)}`}
      stroke={light.paint(RIVER.pole)}
      strokeWidth={n(1.2 * s)}
      strokeLinecap="round"
    />
  );
}

/** The boat with its punter, its passengers and today's Lernen around 0/0, the bow at the waterline; wrapped up in the cold. */
export function Boat({
  s,
  light,
  cold,
  snowed,
  cargo,
}: {
  s: number;
  light: Light;
  cold: boolean;
  snowed: boolean;
  cargo: Cargo;
}) {
  const paint = (colour: string) => light.paint(colour);
  const l = BOAT.length * s;
  const at = (x: number, y: number) => `${n(x * s)} ${n(y * s)}`;
  const loaded = takesSeat(cargo);
  const passengers = [
    { x: loaded ? -26.6 : -25.4, coat: RIVER.coats[0], skin: RIVER.skin[1], hair: RIVER.timber },
    ...(loaded ? [] : [{ x: -19.4, coat: RIVER.coats[1], skin: RIVER.skin[2], hair: RIVER.iron }]),
    { x: loaded ? -6.8 : -13.2, coat: RIVER.coats[2], skin: RIVER.skin[0], hair: RIVER.hull },
  ];
  return (
    <>
      {/* The punter at the stern: trousers, shirt, arms at the pole, a straw hat in the warm months and a cap in the cold. */}
      <Path
        d={`M${at(-37.6, -3)}L${at(-37, -9.6)}h${n(3.2 * s)}L${at(-33, -3)}h${n(-1.7 * s)}l${n(-0.7 * s)} ${n(-4.4 * s)}l${n(-0.6 * s)} ${n(4.4 * s)}Z`}
        fill={paint(RIVER.trousers)}
      />
      <Path
        d={`M${at(-37.6, -9)}v${n(-4.6 * s)}q0 ${n(-2.6 * s)} ${n(2.4 * s)} ${n(-2.6 * s)}t${n(2.4 * s)} ${n(2.6 * s)}v${n(4.6 * s)}Z`}
        fill={paint(cold ? RIVER.coats[3] : RIVER.shirt)}
      />
      <Path
        d={`M${at(-35.4, -14.6)}l${n(2.6 * s)} ${n(-2.2 * s)}M${at(-35.4, -13.4)}l${n(1.2 * s)} ${n(2.4 * s)}`}
        stroke={paint(RIVER.skin[0])}
        strokeWidth={n(1.3 * s)}
        strokeLinecap="round"
      />
      <Circle cx={n(-35.2 * s)} cy={n(-18.4 * s)} r={n(2.1 * s)} fill={paint(RIVER.skin[0])} />
      {cold ? (
        <>
          <Path
            d={`M${at(-37.4, -18.8)}q${n(0.2 * s)} ${n(-2.6 * s)} ${n(2.2 * s)} ${n(-2.6 * s)}t${n(2.2 * s)} ${n(2.6 * s)}Z`}
            fill={paint(RIVER.blanket)}
          />
          <Path
            d={`M${at(-37, -16.2)}h${n(3.4 * s)}M${at(-36.6, -16)}l${n(-1.6 * s)} ${n(3 * s)}`}
            stroke={paint(RIVER.blanket)}
            strokeWidth={n(1.2 * s)}
            strokeLinecap="round"
          />
        </>
      ) : (
        <>
          <Path
            d={`M${at(-38.6, -19.4)}h${n(6.8 * s)}`}
            stroke={paint(RIVER.straw)}
            strokeWidth={n(1.1 * s)}
            strokeLinecap="round"
          />
          <Path
            d={`M${at(-37, -19.6)}v${n(-1.4 * s)}q${n(1.8 * s)} ${n(-1.4 * s)} ${n(3.6 * s)} 0v${n(1.4 * s)}Z`}
            fill={paint(RIVER.straw)}
          />
          <Path d={`M${at(-37, -20)}h${n(3.6 * s)}`} stroke={paint(RIVER.hatBand)} strokeWidth={n(0.7 * s)} />
        </>
      )}
      {passengers.map(({ x, coat, skin, hair }) => (
        <G key={x}>
          <Path
            d={`M${at(x - 2.6, -2)}v${n(-2.8 * s)}q0 ${n(-2.9 * s)} ${n(2.6 * s)} ${n(-2.9 * s)}t${n(2.6 * s)} ${n(2.9 * s)}v${n(2.8 * s)}Z`}
            fill={paint(coat)}
          />
          <Circle cx={n(x * s)} cy={n(-9.3 * s)} r={n(2 * s)} fill={paint(skin)} />
          <Path
            d={`M${at(x - 2.1, -9.2)}q${n(0.1 * s)} ${n(-2.6 * s)} ${n(2.1 * s)} ${n(-2.6 * s)}t${n(2.1 * s)} ${n(2.2 * s)}q${n(-1.6 * s)} ${n(-1 * s)} ${n(-2.6 * s)} ${n(-0.6 * s)}Z`}
            fill={paint(hair)}
          />
        </G>
      ))}
      {cold ? (
        <Path
          d={`M${at(-28.6, -4.4)}q${n(9 * s)} ${n(-1.6 * s)} ${n(18.4 * s)} 0v${n(3 * s)}h${n(-18.4 * s)}Z`}
          fill={paint(RIVER.blanket)}
        />
      ) : null}
      <CargoShapes cargo={cargo} s={s} light={light} />
      <Path
        d={`M0 ${n(-5.6 * s)}L${at(-6, -2.8)}H${n(-l + 4 * s)}L${n(-l)} ${n(-4.8 * s)}Q${n(-l + s)} ${n(2.8 * s)} ${n(-l + 7 * s)} ${n(3 * s)}H${n(-9 * s)}Q${at(-2, 2.6)} 0 ${n(-5.6 * s)}Z`}
        fill={paint(RIVER.hull)}
      />
      <Path
        d={`M${at(-5, 0.2)}H${n(-l + 3 * s)}`}
        stroke={paint(RIVER.hullLight)}
        strokeWidth={n(0.6 * s)}
        opacity={0.8}
      />
      <Path
        d={`M${at(-0.9, -4.1)}L${at(-6.2, -1.6)}H${n(-l + 3.8 * s)}L${n(-l + 0.7 * s)} ${n(-3.4 * s)}`}
        fill="none"
        stroke={paint(RIVER.plank)}
        strokeWidth={n(1.1 * s)}
        strokeLinejoin="round"
      />
      {snowed ? (
        <Path
          d={`M${at(-6.6, -3.2)}H${n(-l + 13 * s)}`}
          stroke={paint(RIVER.snow)}
          strokeWidth={n(1.4 * s)}
          strokeLinecap="round"
        />
      ) : null}
      {light.dark ? (
        <>
          <Path
            d={`M${at(-4.4, -3.6)}v${n(-7 * s)}q0 ${n(-2.4 * s)} ${n(2.6 * s)} ${n(-2.2 * s)}`}
            fill="none"
            stroke={paint(RIVER.iron)}
            strokeWidth={n(0.8 * s)}
          />
          <Circle cx={n(-1.6 * s)} cy={n(-10.4 * s)} r={n(8 * s)} fill={RIVER.glow} opacity={0.2} />
          <Path d={dot(-1.6 * s, -10.4 * s, 1.8 * s)} fill={RIVER.lamp} />
        </>
      ) : null}
    </>
  );
}

/** What the boat leaves on the water: its shadow, the wake behind it and the lantern's light. */
export function Wake({ s, light }: { s: number; light: Light }) {
  const l = BOAT.length * s;
  return (
    <>
      <Ellipse cx={n(-l / 2)} cy={n(4.2 * s)} rx={n(l * 0.52)} ry={n(2 * s)} fill={RIVER.shadow} opacity={0.28} />
      <Path
        d={`M${n(-l - 2 * s)} ${n(3 * s)}q${n(-7 * s)} ${n(1.4 * s)} ${n(-15 * s)} ${n(0.6 * s)}M${n(-l + 2 * s)} ${n(5.6 * s)}q${n(-9 * s)} ${n(2.6 * s)} ${n(-20 * s)} ${n(1.6 * s)}M${n(-4 * s)} ${n(5.4 * s)}h${n(8 * s)}`}
        stroke={RIVER.snow}
        strokeWidth={n(0.8 * s)}
        strokeLinecap="round"
        fill="none"
        opacity={0.4}
      />
      {light.dark ? (
        <Path
          d={[0, 1, 2].map((i) => box(-3.2 * s + i * 0.5 * s, (4 + i * 2.6) * s, (3.4 - i) * s, 1.1 * s)).join("")}
          fill={RIVER.glow}
          opacity={0.45}
        />
      ) : null}
    </>
  );
}
