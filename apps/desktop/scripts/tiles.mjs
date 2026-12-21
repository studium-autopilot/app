/**
 * The Store package's tile and logo images (docs/desktop.md › Microsoft Store package), drawn from the iPhone app's icon
 * (`apps/mobile/assets/icon.png`) at build time. Without images of its own, electron-builder packs its sample ones, which the Store
 * rejects (policy 10.1.1). Each image is the icon scaled down, centred on the icon's own background colour where the tile is wider.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import pngjs from "pngjs";

/**
 * The images the manifest names (`StoreLogo`, `Square44x44Logo`, `Square150x150Logo`, `Wide310x150Logo`), each at 100 % and
 * 200 % scale, and the app icon at the sizes Windows asks for in the taskbar, Start and Explorer (`targetsize`, plated and
 * unplated), so it is never scaled up blurred.
 */
export function tileSpecs() {
  const base = [
    ["StoreLogo", 50, 50],
    ["Square44x44Logo", 44, 44],
    ["Square150x150Logo", 150, 150],
    ["Wide310x150Logo", 310, 150],
  ];
  const specs = base.flatMap(([name, width, height]) => [
    { file: `${name}.png`, width, height },
    { file: `${name}.scale-200.png`, width: width * 2, height: height * 2 },
  ]);
  for (const size of [16, 24, 32, 48, 256]) {
    specs.push({ file: `Square44x44Logo.targetsize-${size}.png`, width: size, height: size });
    specs.push({ file: `Square44x44Logo.targetsize-${size}_altform-unplated.png`, width: size, height: size });
  }
  return specs;
}

/** An RGBA image: `width × height` pixels, four bytes each. */
const blank = (width, height) => ({ width, height, data: new Uint8Array(width * height * 4) });

/**
 * One axis of a box filter: for each output position, the source positions it covers and how much of each (the weights add
 * up to 1), so a downscale averages every source pixel it covers once.
 */
function boxWeights(from, to) {
  const scale = from / to;
  return Array.from({ length: to }, (_, out) => {
    const start = out * scale;
    const end = start + scale;
    const taps = [];
    for (let src = Math.floor(start); src < Math.min(from, Math.ceil(end)); src++) {
      const cover = Math.min(end, src + 1) - Math.max(start, src);
      if (cover > 0) taps.push([src, cover / scale]);
    }
    return taps;
  });
}

/** `image` scaled to `width × height` with a box filter over premultiplied alpha, so edges don't darken. */
export function resize(image, width, height) {
  const xs = boxWeights(image.width, width);
  const ys = boxWeights(image.height, height);
  // Horizontal pass into floats, premultiplied.
  const row = new Float64Array(width * image.height * 4);
  for (let y = 0; y < image.height; y++) {
    for (let x = 0; x < width; x++) {
      const at = (y * width + x) * 4;
      for (const [src, weight] of xs[x]) {
        const from = (y * image.width + src) * 4;
        const alpha = image.data[from + 3] / 255;
        for (let c = 0; c < 3; c++) row[at + c] += image.data[from + c] * alpha * weight;
        row[at + 3] += alpha * weight;
      }
    }
  }
  const out = blank(width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const sum = [0, 0, 0, 0];
      for (const [src, weight] of ys[y]) for (let c = 0; c < 4; c++) sum[c] += row[(src * width + x) * 4 + c] * weight;
      const at = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) out.data[at + c] = sum[3] > 0 ? Math.round(sum[c] / sum[3]) : 0;
      out.data[at + 3] = Math.round(sum[3] * 255);
    }
  }
  return out;
}

/** The colour of the icon's top-left pixel, `#rrggbb`: its background, which fills the tiles round it and the manifest's. */
export const backgroundOf = (icon) =>
  `#${[...icon.data.subarray(0, 3)].map((value) => value.toString(16).padStart(2, "0")).join("")}`;

/** A `width × height` tile: the background colour with the icon, scaled to the shorter side, in the middle. */
export function tile(icon, width, height) {
  const side = Math.min(width, height);
  const scaled = resize(icon, side, side);
  const out = blank(width, height);
  const fill = [...icon.data.subarray(0, 3), 255];
  for (let at = 0; at < out.data.length; at += 4) out.data.set(fill, at);
  const left = Math.floor((width - side) / 2);
  const top = Math.floor((height - side) / 2);
  for (let y = 0; y < side; y++)
    out.data.set(scaled.data.subarray(y * side * 4, (y + 1) * side * 4), ((top + y) * width + left) * 4);
  return out;
}

/**
 * Draws every tile of `tileSpecs` from the PNG at `iconPath` into `<folder>/appx/`, the folder electron-builder reads them from,
 * and returns their paths and the background colour for the manifest.
 */
export function writeTiles(iconPath, folder) {
  const decoded = pngjs.PNG.sync.read(readFileSync(iconPath));
  const icon = { width: decoded.width, height: decoded.height, data: new Uint8Array(decoded.data) };
  const target = join(folder, "appx");
  mkdirSync(target, { recursive: true });
  const files = tileSpecs().map(({ file, width, height }) => {
    const drawn = tile(icon, width, height);
    const png = new pngjs.PNG({ width, height });
    png.data = Buffer.from(drawn.data);
    const path = join(target, file);
    writeFileSync(path, pngjs.PNG.sync.write(png));
    return path;
  });
  return { files, backgroundColor: backgroundOf(icon) };
}
