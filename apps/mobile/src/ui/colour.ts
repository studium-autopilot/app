/**
 * Colour arithmetic for the theme: mixing tints onto a surface, shades of a colour, WCAG contrast and OKLab distance. Pure, so
 * `theme.test.ts` can check every pairing the design rules name without a device.
 */

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export function parseHex(hex: string): Rgb {
  const value = hex.replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(value)) throw new Error(`not a #rrggbb colour: ${hex}`);
  return {
    r: parseInt(value.slice(0, 2), 16),
    g: parseInt(value.slice(2, 4), 16),
    b: parseInt(value.slice(4, 6), 16),
  };
}

const channel = (value: number) => Math.round(Math.min(255, Math.max(0, value))).toString(16).padStart(2, "0");

export function toHex({ r, g, b }: Rgb): string {
  return `#${channel(r)}${channel(g)}${channel(b)}`;
}

/** `share` of `colour` laid over `base` as an opaque colour (what a tint looks like on that surface). */
export function mix(colour: string, base: string, share: number): string {
  const a = parseHex(colour);
  const b = parseHex(base);
  return toHex({ r: a.r * share + b.r * (1 - share), g: a.g * share + b.g * (1 - share), b: a.b * share + b.b * (1 - share) });
}

export function withAlpha(colour: string, alpha: number): string {
  const { r, g, b } = parseHex(colour);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** A `withAlpha` colour laid over `base` as the opaque colour it gives there (today's cell: `todaySoft` on the card). */
export function over(rgba: string, base: string): string {
  const [r = 0, g = 0, b = 0, alpha = 0] = (rgba.match(/[\d.]+/g) ?? []).map(Number);
  return mix(toHex({ r, g, b }), base, alpha);
}

function linear(value: number): number {
  const c = value / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex: string): number {
  const { r, g, b } = parseHex(hex);
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

/** WCAG 2 contrast ratio, 1–21. */
export function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

export interface OkLab {
  l: number;
  a: number;
  b: number;
}

export function toOkLab(hex: string): OkLab {
  const { r, g, b } = parseHex(hex);
  const lr = linear(r);
  const lg = linear(g);
  const lb = linear(b);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return {
    l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  };
}

/** Euclidean distance in OKLab: about 0.02 is barely visible, 0.1 clearly different, 0.2 different at a glance. */
export function okLabDistance(x: string, y: string): number {
  const a = toOkLab(x);
  const b = toOkLab(y);
  return Math.hypot(a.l - b.l, a.a - b.a, a.b - b.b);
}

const gamma = (value: number) => 255 * (value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055);

/** OKLab to sRGB channels, 0–255 where the colour exists in sRGB and outside that range where it doesn't. */
function fromOkLab({ l, a, b }: OkLab): Rgb {
  const lc = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const mc = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const sc = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return {
    r: gamma(4.0767416621 * lc - 3.3077115913 * mc + 0.2309699292 * sc),
    g: gamma(-1.2684380046 * lc + 2.6097574011 * mc - 0.3413193965 * sc),
    b: gamma(-0.0041960863 * lc - 0.7034186147 * mc + 1.707614701 * sc),
  };
}

/** OKLCH chroma: how colourful a colour is, whatever its hue. */
export function chroma(hex: string): number {
  const { a, b } = toOkLab(hex);
  return Math.hypot(a, b);
}

/** OKLCH hue in degrees: 30 red, 90 yellow, 145 green, 200 teal, 260 blue, 330 pink. */
export function hue(hex: string): number {
  const { a, b } = toOkLab(hex);
  return ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
}

/**
 * `colour` at another OKLab lightness (0 black, 1 white), keeping its hue and as much of its chroma as sRGB has there: what
 * fills and marks start from. Mixing a colour toward black or white instead greys it.
 */
export function shade(colour: string, lightness: number): string {
  const { a, b } = toOkLab(colour);
  const inGamut = ({ r, g, b: blue }: Rgb) => [r, g, blue].every((value) => value >= -0.5 && value <= 255.5);
  let low = 0;
  let high = 1;
  for (let i = 0; i < 16; i++) {
    const keep = (low + high) / 2;
    if (inGamut(fromOkLab({ l: lightness, a: a * keep, b: b * keep }))) low = keep;
    else high = keep;
  }
  const full = fromOkLab({ l: lightness, a, b });
  return toHex(inGamut(full) ? full : fromOkLab({ l: lightness, a: a * low, b: b * low }));
}

/**
 * The `shade` of `colour` whose luminance is `target`: marks set by brightness first (`theme.marks`, the semester strip) that
 * stay as colourful as their text colour.
 */
export function atLuminance(colour: string, target: number): string {
  let low = 0;
  let high = 1;
  for (let i = 0; i < 20; i++) {
    const lightness = (low + high) / 2;
    if (luminance(shade(colour, lightness)) < target) low = lightness;
    else high = lightness;
  }
  return shade(colour, (low + high) / 2);
}
