import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { conjunction, conjunctionText, licenceFiles, localText, normalise, OWN, standardTexts } from "./licenses.mjs";

const MIT = "MIT License\n\nCopyright (c) 2020 Someone\n\nPermission is hereby granted, free of charge, to any person …\r\n";
const APACHE = "\n                                 Apache License\n                           Version 2.0, January 2004\n\n   TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION\n …";
const APACHE_ELSEWHERE = "Apache License\nVersion 2.0, January 2004\n\nTERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION … (another package's copy)";

const dirs = [];
afterEach(() => dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

/** A package folder holding `files` (name → text). */
function packageDir(files) {
  const dir = mkdtempSync(join(tmpdir(), "sa-licenses-test-"));
  dirs.push(dir);
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
  return dir;
}

describe("conjunction", () => {
  it("lists every licence of an AND expression, in parentheses too", () => {
    expect(conjunction("MIT AND Apache-2.0")).toEqual(["MIT", "Apache-2.0"]);
    expect(conjunction("(MIT AND Apache-2.0 AND OFL-1.1)")).toEqual(["MIT", "Apache-2.0", "OFL-1.1"]);
  });

  it("is null for one licence and for a choice", () => {
    expect(conjunction("MIT")).toBeNull();
    expect(conjunction("MIT OR Apache-2.0")).toBeNull();
    expect(conjunction("(MIT OR Apache-2.0)")).toBeNull();
  });

  it("refuses AND mixed with OR, which it doesn't read", () => {
    expect(() => conjunction("(MIT OR Apache-2.0) AND BSD-3-Clause")).toThrow(/only plain licences joined by AND/);
  });
});

describe("conjunctionText", () => {
  it("holds both texts when the package ships both, as @expo-google-fonts/material-symbols does", () => {
    const files = licenceFiles(packageDir({ LICENSE: MIT, LICENSE_FONT: APACHE, "README.md": "Apache License Version 2.0" }));
    const text = conjunctionText("fonts", ["MIT", "Apache-2.0"], files, new Map());
    expect(text).toBe(`MIT\n\n${MIT.trim()}\n\n\nApache-2.0\n\n${APACHE.trim()}`);
  });

  it("takes a standard text the package doesn't ship from another package licensed under it alone", () => {
    const standard = standardTexts([
      { name: "z-apache", license: "Apache-2.0", text: "Apache License\nVersion 2.0 (z's copy)" },
      { name: "a-apache", license: "Apache-2.0", text: APACHE_ELSEWHERE },
      { name: "mixed", license: "MIT AND Apache-2.0", text: "Apache License\nVersion 2.0 (mixed)" },
      { name: "mit", license: "MIT", text: MIT },
    ]);
    const text = conjunctionText("fonts", ["MIT", "Apache-2.0"], licenceFiles(packageDir({ LICENSE: MIT })), standard);
    expect(text).toBe(`MIT\n\n${MIT.trim()}\n\n\nApache-2.0\n\n${APACHE_ELSEWHERE}`);
  });

  it("never borrows a text that names a copyright holder, and fails when a standard text is nowhere", () => {
    const apacheOnly = licenceFiles(packageDir({ LICENSE: APACHE }));
    const standard = new Map([["MIT", MIT]]);
    expect(() => conjunctionText("fonts", ["MIT", "Apache-2.0"], apacheOnly, standard)).toThrow("fonts: no MIT text among its licence files");
    const mitOnly = licenceFiles(packageDir({ LICENSE: MIT }));
    expect(() => conjunctionText("fonts", ["MIT", "Apache-2.0"], mitOnly, new Map())).toThrow("no Apache-2.0 text among its licence files or the list's");
  });

  it("stores one file once when it holds every licence", () => {
    const both = `${MIT}\n\n${APACHE}`;
    expect(conjunctionText("both", ["MIT", "Apache-2.0"], [both], new Map())).toBe(normalise(both));
  });

  it("takes no file that only names the licence for its text", () => {
    const named = licenceFiles(packageDir({ LICENSE: MIT, LICENSE_FONT: 'Licensed under the Apache License, Version 2.0 (the "License").' }));
    expect(() => conjunctionText("fonts", ["MIT", "Apache-2.0"], named, new Map())).toThrow("no Apache-2.0 text among its licence files");
  });

  it("fails on a licence it can't recognise", () => {
    expect(() => conjunctionText("x", ["MIT", "CC-BY-4.0"], [MIT], new Map())).toThrow("add one to PHRASES");
  });
});

describe("a choice (OR) as before", () => {
  it("keeps the one LICENSE file, not the others", () => {
    const dir = packageDir({ LICENSE: MIT, "LICENSE-APACHE": APACHE });
    expect(conjunction("MIT OR Apache-2.0")).toBeNull();
    expect(localText(dir)).toBe(MIT);
  });

  it("finds no local text when the files are named per licence only, so the repo's LICENSE is fetched", () => {
    expect(localText(packageDir({ "LICENSE-MIT": MIT, "LICENSE-APACHE": APACHE }))).toBeNull();
  });
});

describe("OWN", () => {
  it("counts every folder in apps/mobile/modules as the app's own, so none is looked up as an npm package", () => {
    const dir = fileURLToPath(new URL("../apps/mobile/modules", import.meta.url));
    const modules = readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name);
    expect(modules).toContain("key-attest");
    expect(modules.filter((name) => !OWN.test(name))).toEqual([]);
    expect(OWN.test("@studium-autopilot/core")).toBe(true);
    expect(OWN.test("app-attest-polyfill")).toBe(false);
    expect(OWN.test("expo-crypto")).toBe(false);
  });
});
