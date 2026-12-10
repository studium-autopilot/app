import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const src = fileURLToPath(new URL("../", import.meta.url));

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) && !name.endsWith(".test.ts") ? [path] : [];
  });
}

describe("one row family and one tone map (Philip, 11.11.: 'Unify')", () => {
  const files = sources(src);

  it("keeps no list row of its own beside DenseRow", () => {
    const own = files.filter((file) => /export function (LearningRow|DocRow)\b/.test(readFileSync(file, "utf8")));
    expect(own).toEqual([]);
  });

  it("cuts no row's title or meta line to one line, where it would end in \"…\" (a mail's sender did, 12.11.)", () => {
    const cut = files.filter((file) => /(metaLines|titleLines)=\{1\}/.test(readFileSync(file, "utf8")));
    expect(cut).toEqual([]);
  });

  it("maps a state's tone to its text colour in labels.ts only", () => {
    const maps = files.filter((file) => /Record<Tone, TextTone>/.test(readFileSync(file, "utf8")));
    expect(maps.map((file) => file.slice(src.length).split(/[\\/]/).join("/"))).toEqual(["ui/labels.ts"]);
  });
});
