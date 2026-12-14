import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { DEVICES, localShots, pngSize, sameShots, stateProblem } from "./store-listing.mjs";

/** The first bytes of a PNG of that size: signature, then the IHDR chunk's length, type, width and height. */
function png(width, height, tail = "x") {
  const head = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(head);
  head.writeUInt32BE(13, 8);
  head.write("IHDR", 12, "ascii");
  head.writeUInt32BE(width, 16);
  head.writeUInt32BE(height, 20);
  return Buffer.concat([head, Buffer.from(tail)]);
}

const [iphone, ipad] = DEVICES;
const dirs = [];
function folder(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "store-listing-"));
  dirs.push(dir);
  for (const [name, bytes] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), bytes);
  }
  return dir;
}
afterEach(() => dirs.splice(0).forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));

describe("stateProblem", () => {
  it("lets screenshots change before submission and after a rejection", () => {
    for (const state of ["PREPARE_FOR_SUBMISSION", "DEVELOPER_REJECTED", "REJECTED", "METADATA_REJECTED"]) expect(stateProblem("1.0.8", state)).toBeNull();
  });

  it("says why not while in review or once approved", () => {
    expect(stateProblem("1.0.7", "WAITING_FOR_REVIEW")).toMatch(/1\.0\.7 is WAITING_FOR_REVIEW/);
    expect(stateProblem("1.0.7", "READY_FOR_SALE")).toMatch(/before it is submitted/);
  });
});

describe("pngSize", () => {
  it("reads width and height from the header", () => {
    expect(pngSize(png(1320, 2868))).toEqual({ width: 1320, height: 2868 });
  });

  it("refuses what isn't a PNG", () => {
    expect(pngSize(Buffer.from("GIF89a and more bytes than a header"))).toBeNull();
    expect(pngSize(Buffer.alloc(8))).toBeNull();
  });
});

describe("localShots", () => {
  it("takes the numbered PNGs in order with their MD5, and ignores other files", () => {
    const dir = folder({ "iphone/02-b.png": png(1320, 2868, "b"), "iphone/01-a.png": png(1320, 2868, "a"), "iphone/notes.txt": "x" });
    const shots = localShots(dir, iphone);
    expect(shots.map((s) => s.name)).toEqual(["01-a.png", "02-b.png"]);
    expect(shots[0].checksum).toMatch(/^[0-9a-f]{32}$/);
    expect(shots[0].checksum).not.toBe(shots[1].checksum);
  });

  it("is empty without the device's folder", () => {
    expect(localShots(folder({ "iphone/01-a.png": png(1320, 2868) }), ipad)).toEqual([]);
  });

  it("refuses an image of the wrong size and more than ten", () => {
    expect(() => localShots(folder({ "ipad/01-a.png": png(1320, 2868) }), ipad)).toThrow(/1320 × 2868, expected 2064 × 2752/);
    const eleven = Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`iphone/${String(i + 1).padStart(2, "0")}-x.png`, png(1320, 2868)]));
    expect(() => localShots(folder(eleven), iphone)).toThrow(/11 images, Apple takes at most 10/);
  });
});

describe("sameShots", () => {
  const local = [{ name: "01-a.png", checksum: "aa" }, { name: "02-b.png", checksum: "bb" }];
  it("matches the same files in the same order only", () => {
    expect(sameShots([{ fileName: "01-a.png", checksum: "aa" }, { fileName: "02-b.png", checksum: "bb" }], local)).toBe(true);
    expect(sameShots([{ fileName: "02-b.png", checksum: "bb" }, { fileName: "01-a.png", checksum: "aa" }], local)).toBe(false);
    expect(sameShots([{ fileName: "01-a.png", checksum: "zz" }, { fileName: "02-b.png", checksum: "bb" }], local)).toBe(false);
    expect(sameShots([{ fileName: "01-a.png", checksum: "aa" }], local)).toBe(false);
  });
});
