import { RIVER } from "../../../../ui/tokens";
import type { Light } from "../../../today/scene/light";
import { box, dot, n } from "../../../today/scene/pen";
import type { Brush, TownFrame } from "./brush";

/** The Schlossberg with its terraces and Hohentübingen on top, and the Österberg behind the other end of the town. */
export function drawHills(brush: Brush, frame: TownFrame, light: Light): void {
  const { width: w, base, s } = frame;
  const left = w * 0.05;
  const wide = w * 0.36;
  const x = left + wide * 0.3;
  const y = base - 44 * s;
  const length = 50 * s;
  const stone = light.paint(RIVER.castle, 0.38);
  const roof = light.paint(RIVER.castleRoof, 0.38);
  const towers = [x - 3 * s, x + length - 5 * s];
  brush.fill(
    `M${n(w * 0.62)} ${base}C${n(w * 0.76)} ${n(base - 30 * s)} ${n(w * 0.88)} ${n(base - 44 * s)} ${n(w * 1.04)} ${n(base - 34 * s)}V${base}Z`,
    light.paint(RIVER.farHill, 0.62),
  );
  brush.fill(
    `M${n(-w * 0.06)} ${base}C${n(w * 0.02)} ${n(base - 34 * s)} ${n(left + wide * 0.3)} ${n(base - 49 * s)} ${n(left + wide * 0.55)} ${n(base - 45 * s)}S${n(left + wide)} ${n(base - 14 * s)} ${n(w * 0.56)} ${base}Z`,
    light.paint(RIVER.hill, 0.42),
  );
  brush.line(
    [0.24, 0.42, 0.6]
      .map(
        (k) =>
          `M${n(-w * 0.02 + k * wide * 0.4)} ${n(base - (8 + k * 34) * s)}Q${n(left + wide * 0.4)} ${n(base - (20 + k * 34) * s)} ${n(w * 0.5 - k * wide * 0.36)} ${n(base - (4 + k * 30) * s)}`,
      )
      .join(""),
    light.paint(RIVER.vineyard, 0.42),
    0.8 * s,
    0.5,
  );
  brush.fill(`M${n(x)} ${n(y + 7 * s)}v${n(-14 * s)}h${n(length)}v${n(14 * s)}Z`, stone);
  brush.fill(
    `M${n(x - s)} ${n(y - 6.6 * s)}l${n(4.4 * s)} ${n(-6.6 * s)}h${n(length - 6.8 * s)}l${n(4.4 * s)} ${n(6.6 * s)}Z`,
    roof,
  );
  brush.fill(
    `M${n(x + length * 0.44)} ${n(y + 7 * s)}v${n(-20 * s)}l${n(3.6 * s)} ${n(-5 * s)}l${n(3.6 * s)} ${n(5 * s)}v${n(20 * s)}Z`,
    stone,
  );
  brush.fill(
    towers.map((tower) => `M${n(tower)} ${n(y + 8 * s)}v${n(-18 * s)}h${n(8 * s)}v${n(18 * s)}Z`).join(""),
    light.paint(RIVER.castle, 0.3),
  );
  brush.fill(
    towers
      .map(
        (tower) =>
          `M${n(tower - s)} ${n(y - 10 * s)}q${n(1.4 * s)} ${n(-6 * s)} ${n(5 * s)} ${n(-9 * s)}q${n(3.6 * s)} ${n(3 * s)} ${n(5 * s)} ${n(9 * s)}Z`,
      )
      .join(""),
    roof,
  );
  brush.fill(
    Array.from({ length: 7 }, (_, i) => box(x + (8 + i * 5.2) * s, y - 2.6 * s, 1.5 * s, 2.6 * s)).join(""),
    light.dark ? RIVER.glow : light.paint(RIVER.castleRoof, 0.5),
    light.dark ? 0.75 : 0.8,
  );
}

/** The Stiftskirche over the roofs. Its clock shows the time. */
export function drawChurch(brush: Brush, frame: TownFrame, light: Light, minute: number): void {
  const { width: w, base, s } = frame;
  const x = w * 0.69;
  const top = base - 62 * s;
  const stone = light.paint(RIVER.church, 0.26);
  const spire = light.paint(RIVER.spire, 0.24);
  const cx = x + 6 * s;
  const cy = top + 21 * s;
  const r = 2.9 * s;
  const hand = (turns: number, length: number) =>
    `M${n(cx)} ${n(cy)}L${n(cx + Math.sin(turns * 2 * Math.PI) * length)} ${n(cy - Math.cos(turns * 2 * Math.PI) * length)}`;
  brush.fill(
    `M${n(x - 30 * s)} ${base}v${n(-31 * s)}l${n(5 * s)} ${n(-15 * s)}h${n(25 * s)}v${n(46 * s)}Z`,
    light.paint(RIVER.churchRoof, 0.32),
  );
  brush.fill(`M${n(x)} ${base}V${n(top + 15 * s)}h${n(12 * s)}V${base}Z`, stone);
  brush.fill(box(x + 9 * s, top + 15 * s, 3 * s, 47 * s), light.shade, 0.12);
  brush.fill(box(x - 1.2 * s, top + 14 * s, 14.4 * s, 1.8 * s), light.paint(RIVER.quayEdge, 0.2));
  brush.fill(`M${n(x + 1.6 * s)} ${n(top + 14 * s)}v${n(-8 * s)}h${n(8.8 * s)}v${n(8 * s)}Z`, stone);
  brush.fill(
    [3.2, 6.6]
      .map(
        (dx) =>
          `M${n(x + dx * s)} ${n(top + 13 * s)}v${n(-3.6 * s)}q${n(1 * s)} ${n(-2 * s)} ${n(2 * s)} 0v${n(3.6 * s)}Z`,
      )
      .join(""),
    light.dark ? RIVER.glow : light.paint(RIVER.iron, 0.35),
    0.85,
  );
  brush.fill(
    `M${n(x + 0.4 * s)} ${n(top + 6 * s)}q${n(4.4 * s)} ${n(-4 * s)} ${n(5.6 * s)} ${n(-18 * s)}q${n(1.2 * s)} ${n(14 * s)} ${n(5.6 * s)} ${n(18 * s)}Z`,
    spire,
  );
  brush.line(`M${n(cx)} ${n(top - 12 * s)}v${n(-4 * s)}`, spire, 0.7 * s);
  brush.fill(dot(cx, cy, r + 0.4 * s), light.paint(RIVER.iron, 0.2));
  brush.fill(dot(cx, cy, r), light.dark ? RIVER.lamp : light.paint(RIVER.clock));
  brush.line(`${hand(minute / 720, r * 0.52)}${hand((minute % 60) / 60, r * 0.8)}`, RIVER.iron, 0.6 * s);
}

/** The Hölderlinturm on the bank: yellow, round, under its cone. */
export function drawTower(brush: Brush, frame: TownFrame, light: Light): void {
  const { width: w, base, s } = frame;
  const x = w * 0.52;
  const wide = 16 * s;
  const roof = light.paint(RIVER.towerRoof, 0.08);
  brush.fill(`M${n(x)} ${base}v${n(-28 * s)}h${n(wide)}V${base}Z`, light.paint(RIVER.tower, 0.1));
  brush.fill(`M${n(x + wide * 0.64)} ${base}v${n(-28 * s)}h${n(wide * 0.36)}V${base}Z`, light.shade, 0.16);
  brush.fill(box(x, base - 13.4 * s, wide, 0.9 * s), light.paint(RIVER.quayEdge, 0.1));
  const windows = [0, 1, 2].flatMap((row) =>
    [3.2, 9].map((dx) => box(x + dx * s, base - (25 - row * 7) * s, 2.8 * s, 4 * s)),
  );
  brush.fill(windows.filter((_, i) => !(light.dark && i % 3 !== 1)).join(""), light.paint(RIVER.towerRoof, 0.25));
  if (light.dark) brush.fill(windows.filter((_, i) => i % 3 !== 1).join(""), RIVER.glow);
  brush.fill(
    `M${n(x - 1.8 * s)} ${n(base - 27.4 * s)}Q${n(x + wide * 0.36)} ${n(base - 34 * s)} ${n(x + wide / 2)} ${n(base - 47 * s)}Q${n(x + wide * 0.64)} ${n(base - 34 * s)} ${n(x + wide + 1.8 * s)} ${n(base - 27.4 * s)}Z`,
    roof,
  );
  brush.line(`M${n(x + wide / 2)} ${n(base - 46 * s)}v${n(-4 * s)}`, roof, 0.8 * s);
}
