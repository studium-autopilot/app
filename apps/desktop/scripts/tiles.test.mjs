import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import pngjs from "pngjs";
import { afterEach, describe, expect, it } from "vitest";
import { pngSize } from "./storeCheck.mjs";
import { backgroundOf, resize, tile, tileSpecs, writeTiles } from "./tiles.mjs";

/** An invented icon: a background colour with a white square in the middle half. */
function icon(side = 64) {
  const data = new Uint8Array(side * side * 4);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const inside = x >= side / 4 && x < (side * 3) / 4 && y >= side / 4 && y < (side * 3) / 4;
      data.set(inside ? [255, 255, 255, 255] : [40, 100, 188, 255], (y * side + x) * 4);
    }
  }
  return { width: side, height: side, data };
}
const pixel = (image, x, y) => [...image.data.subarray((y * image.width + x) * 4, (y * image.width + x) * 4 + 4)];

let folder;
afterEach(() => folder && rmSync(folder, { recursive: true, force: true }));

describe("tileSpecs", () => {
  it("has the four images the manifest names at 100 % and 200 %, and the app icon at each target size, plated and unplated", () => {
    const specs = tileSpecs();
    for (const [name, width, height] of [["StoreLogo", 50, 50], ["Square44x44Logo", 44, 44], ["Square150x150Logo", 150, 150], ["Wide310x150Logo", 310, 150]]) {
      expect(specs).toContainEqual({ file: `${name}.png`, width, height });
      expect(specs).toContainEqual({ file: `${name}.scale-200.png`, width: width * 2, height: height * 2 });
    }
    for (const size of [16, 24, 32, 48, 256]) {
      expect(specs).toContainEqual({ file: `Square44x44Logo.targetsize-${size}.png`, width: size, height: size });
      expect(specs).toContainEqual({ file: `Square44x44Logo.targetsize-${size}_altform-unplated.png`, width: size, height: size });
    }
    expect(specs).toHaveLength(18);
  });
});

describe("drawing", () => {
  it("averages what each pixel covers when it scales down", () => {
    const half = resize(icon(64), 32, 32);
    expect(pixel(half, 0, 0)).toEqual([40, 100, 188, 255]);
    expect(pixel(half, 16, 16)).toEqual([255, 255, 255, 255]);
    // A 3×3 image to 2×2: the middle row and column are shared, so a corner pixel is 4/9 the corner, 4/9 the edges, 1/9 the middle.
    const nine = { width: 3, height: 3, data: new Uint8Array(36) };
    for (let i = 0; i < 9; i++) nine.data.set([i === 4 ? 90 : 0, 0, 0, 255], i * 4);
    expect(pixel(resize(nine, 2, 2), 0, 0)).toEqual([10, 0, 0, 255]);
  });

  it("puts the icon in the middle of a wide tile, on the icon's background", () => {
    const wide = tile(icon(64), 62, 30);
    expect(backgroundOf(icon())).toBe("#2864bc");
    expect(pixel(wide, 0, 0)).toEqual([40, 100, 188, 255]);
    expect(pixel(wide, 61, 29)).toEqual([40, 100, 188, 255]);
    expect(pixel(wide, 31, 15)).toEqual([255, 255, 255, 255]);
  });

  it("writes every tile at its size into appx/, where electron-builder looks", () => {
    folder = mkdtempSync(join(tmpdir(), "sa-tiles-"));
    const png = new pngjs.PNG({ width: 64, height: 64 });
    png.data = Buffer.from(icon(64).data);
    writeFileSync(join(folder, "icon.png"), pngjs.PNG.sync.write(png));
    const { files, backgroundColor } = writeTiles(join(folder, "icon.png"), join(folder, "build"));
    expect(backgroundColor).toBe("#2864bc");
    expect(files.map((path) => basename(path))).toEqual(tileSpecs().map((spec) => spec.file));
    for (const [i, spec] of tileSpecs().entries()) {
      expect(files[i]).toBe(join(folder, "build", "appx", spec.file));
      expect(pngSize(readFileSync(files[i])), spec.file).toEqual({ width: spec.width, height: spec.height });
    }
  });
});
