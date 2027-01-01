#!/usr/bin/env node
// Writes apps/mobile/assets/licenses.json: the licences of everything the app ships, for Einstellungen › Lizenzen.
//
//   node scripts/licenses.mjs [--export <dir>] [--offline]
//
// JavaScript: the npm packages in the iOS and Android release bundles, read from the source maps of `expo export` (npm ls
// would list build tools that never ship). One list for both apps: a package only one platform's bundle pulls in is listed too.
// Native: the packages autolinking adds to the iOS and Android builds, plus the libraries React Native and expo-updates pull in
// as pods, with their licence texts from GitHub. Fonts: the files in apps/mobile/assets/fonts. The Windows app's own: Electron,
// its Chromium and the PDF reader, marked `windows` (only that app's Lizenzen lists them). <dir> is an export of
// `node scripts/release-bundle.mjs export`; without --export the script runs that itself (about 3 min). Run it after a
// dependency change and commit the result. A text the committed list holds for the same package and version is taken from it
// (scripts/licenses-known.mjs); --offline downloads nothing and fails on anything new (Checks: GitHub's limits and moving
// branches can't fail or change the check).
//
// A package licensed under several licences at once ("MIT AND Apache-2.0") carries the text of each, from its own licence files,
// or for a licence whose text names no copyright holder (STANDARD) from another package in the list licensed under it alone. A
// choice ("MIT OR Apache-2.0") keeps the one licence file the package ships, as any other package.
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { knownEntry, knownTexts, textSource } from "./licenses-known.mjs";
import { bundleDir, exportBundles, exportEnv, PLATFORMS } from "./release-bundle.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const app = join(root, "apps/mobile");
const out = join(app, "assets/licenses.json");
const offline = process.argv.includes("--offline");
const committed = existsSync(out) ? JSON.parse(readFileSync(out, "utf8")) : null;
/** A licence text by package and version: the committed list's, else (online only) the first of these GitHub paths. */
const textFor = textSource(knownTexts(committed), {
  offline,
  fetch: (...paths) => fetchFirst(...paths),
  list: "apps/mobile/assets/licenses.json",
});
/** As `textFor`, for a text that is several files, each of them required: the list keeps them as one text. */
const joinedTextFor = textSource(knownTexts(committed), {
  offline,
  fetch: async (...paths) => {
    const texts = [];
    for (const path of paths) texts.push((await fetchFirst(path)) ?? fail(`${path} not found`));
    return texts.map(normalise).join("\n\n\n");
  },
  list: "apps/mobile/assets/licenses.json",
});

/** Pods from neither npm nor autolinking, at the versions of runtime 1's `Podfile.lock`. Check them after an SDK upgrade. */
const PODS = [
  { name: "boost", version: "1.84.0", license: "BSL-1.0", text: "boostorg/boost/boost-1.84.0/LICENSE_1_0.txt" },
  {
    name: "double-conversion",
    version: "1.1.6",
    license: "BSD-3-Clause",
    text: "google/double-conversion/v1.1.6/LICENSE",
  },
  { name: "fast_float", version: "8.0.0", license: "MIT", text: "fastfloat/fast_float/v8.0.0/LICENSE-MIT" },
  { name: "fmt", version: "12.1.0", license: "MIT", text: "fmtlib/fmt/12.1.0/LICENSE" },
  { name: "folly", version: "2024.11.18.00", license: "Apache-2.0", text: "facebook/folly/v2024.11.18.00/LICENSE" },
  { name: "glog", version: "0.3.5", license: "BSD-3-Clause", text: "google/glog/v0.3.5/COPYING" },
  { name: "Hermes", version: "260318099.0.5", license: "MIT", text: "facebook/hermes/hermes-v260318099.0.5/LICENSE" },
  {
    name: "Reachability.swift",
    version: "5.2.4",
    license: "MIT",
    text: "ashleymills/Reachability.swift/v5.2.4/LICENSE",
  },
  {
    name: "SocketRocket",
    version: "0.7.1",
    license: "BSD-3-Clause",
    text: "facebookincubator/SocketRocket/0.7.1/LICENSE",
  },
];

/**
 * Native code only the Android app bundles, from neither npm nor autolinking: PdfiumAndroid (the document-files module's
 * `build.gradle`) with PDFium, and the parts PDFium is built from (its `third_party` and DEPS around the library's PDFium build,
 * August 2025; a version only where that pins one). Check them when the module's PdfiumAndroid changes. Several paths: one text.
 */
const PDFIUM = "chromium/pdfium/42a1d4662865d8b2f3a6e5d52655e966759f6224/third_party";
const ANDROID_NATIVE = [
  {
    name: "PdfiumAndroid",
    version: "2.0.1",
    license: "Apache-2.0 AND BSD-3-Clause",
    text: "johngray1965/PdfiumAndroidKt/2.0.1/LICENSE",
  },
  { name: "Abseil", version: "", license: "Apache-2.0", text: "abseil/abseil-cpp/20250512.1/LICENSE" },
  { name: "Anti-Grain Geometry", version: "2.3", license: "MIT", text: `${PDFIUM}/agg23/copying` },
  {
    name: "FreeType",
    version: "",
    license: "FTL",
    text: "freetype/freetype/39d85f1692409240896548c468c64988fbe72b51/docs/FTL.TXT",
  },
  {
    name: "libjpeg-turbo",
    version: "",
    license: "IJG AND BSD-3-Clause AND Zlib",
    text: ["libjpeg-turbo/libjpeg-turbo/3.1.0/LICENSE.md", "libjpeg-turbo/libjpeg-turbo/3.1.0/README.ijg"],
  },
  { name: "Little CMS", version: "2.15", license: "MIT", text: `${PDFIUM}/lcms/LICENSE` },
  { name: "OpenJPEG", version: "2.5.3", license: "BSD-2-Clause", text: `${PDFIUM}/libopenjpeg/LICENSE` },
  { name: "zlib", version: "", license: "Zlib", text: "madler/zlib/v1.3.1/LICENSE" },
];

/** Fonts in apps/mobile/assets/fonts, with the licence next to them. Vollkorn LF is Vollkorn with lining figures. */
const FONTS = [{ name: "Vollkorn", version: "5.001", license: "OFL-1.1", text: "apps/mobile/assets/fonts/OFL.txt" }];

/**
 * What only the Windows app ships: Electron at the version the lock has and the Chromium it is built on (its DEPS file names
 * it), with their licence texts from GitHub, and the PDF reader. The licences of Chromium's and PDFium's own parts ship beside the
 * app (`LICENSES.chromium.html`, `LICENSES.pdfium.md`).
 */
async function windowsEntries() {
  const desktopRequire = createRequire(join(root, "apps/desktop/package.json"));
  const version = JSON.parse(readFileSync(desktopRequire.resolve("electron/package.json"), "utf8")).version;
  // The Chromium listed with this Electron, when the list has this Electron; else the one its DEPS names.
  const listed =
    knownEntry(committed, "Electron")?.version === version ? knownEntry(committed, "Chromium")?.version : undefined;
  const chromium =
    listed ??
    (await textFor("Electron DEPS", version, `electron/electron/v${version}/DEPS`))?.match(
      /'chromium_version':\s*'([\d.]+)'/,
    )?.[1];
  if (!chromium) throw new Error(`Electron ${version}: no Chromium version in its DEPS`);
  const entries = [
    {
      name: "Electron",
      version,
      license: "MIT",
      text: await textFor("Electron", version, `electron/electron/v${version}/LICENSE`),
    },
    {
      name: "Chromium",
      version: chromium,
      license: "BSD-3-Clause",
      text: await textFor("Chromium", chromium, `chromium/chromium/${chromium}/LICENSE`),
    },
  ];
  for (const entry of entries)
    if (!entry.text) throw new Error(`${entry.name} ${entry.version}: no licence text on GitHub`);
  // The PDF reader: its package and the PDFium in it, whose text is the notices' section of that name.
  const reader = dirname(dirname(desktopRequire.resolve("@hyzyla/pdfium/pdfium.wasm")));
  const notices = readFileSync(join(reader, "THIRD_PARTY_NOTICES.md"), "utf8");
  const text = notices.match(/^## PDFium\n+```text\n([\s\S]*?)\n```$/m)?.[1];
  const branch = notices.match(/^\| PDFium +\| \[chromium\/(\d+)\]/m)?.[1];
  if (!text || !branch) throw new Error("@hyzyla/pdfium: PDFium's licence or version isn't in its notices");
  const { name, version: packaged, license } = JSON.parse(readFileSync(join(reader, "package.json"), "utf8"));
  entries.push(
    { name, version: packaged, license, text: localText(reader) },
    { name: "PDFium", version: branch, license: "BSD-3-Clause AND Apache-2.0", text },
  );
  return entries.map((entry) => ({ ...entry, windows: true }));
}

/** Our own code: the workspace packages and the local native modules, every folder in apps/mobile/modules (a new one too). */
const modules = readdirSync(join(app, "modules"), { withFileTypes: true }).filter((entry) => entry.isDirectory());
export const OWN = new RegExp(`^(@studium-autopilot/|(${modules.map((entry) => entry.name).join("|")})$)`);

/** Runs a package's CLI as a release build would: without the screenshot build's debug switch. */
function run(cli, args) {
  const env = exportEnv(process.env);
  return execFileSync(process.execPath, [join(root, "node_modules", cli), ...args], {
    cwd: app,
    encoding: "utf8",
    env,
    maxBuffer: 64 << 20,
  });
}

/** The package folder of a bundled file: `/node_modules/a/node_modules/@b/c/x.js` → `<root>/node_modules/a/node_modules/@b/c`. */
function packageDirOf(source) {
  const at = source.lastIndexOf("node_modules/");
  if (at < 0) return null;
  const [scope, name] = source.slice(at + "node_modules/".length).split("/");
  return join(root, source.slice(0, at), "node_modules", scope.startsWith("@") ? `${scope}/${name}` : scope);
}

function bundledPackageDirs() {
  const at = process.argv.indexOf("--export");
  const dir = at > 0 ? resolve(process.argv[at + 1]) : mkdtempSync(join(tmpdir(), "sa-licenses-"));
  if (at < 0) exportBundles(dir);
  const sources = PLATFORMS.flatMap((platform) => {
    const js = bundleDir(dir, platform);
    const map = existsSync(js) && readdirSync(js).find((file) => file.endsWith(".map"));
    if (!map) throw new Error(`no ${platform} source map in ${js}: export with scripts/release-bundle.mjs`);
    return JSON.parse(readFileSync(join(js, map), "utf8")).sources;
  });
  if (at < 0) rmSync(dir, { recursive: true, force: true });
  return sources.map(packageDirOf).filter((path) => path !== null);
}

function nativePackageDirs() {
  const autolinking = "expo-modules-autolinking/bin/expo-modules-autolinking.js";
  const require = createRequire(join(app, "package.json"));
  return [
    dirname(require.resolve("react-native/package.json")),
    ...[
      ["apple", "ios"],
      ["android", "android"],
    ].flatMap(([expoPlatform, platform]) => {
      const expo = JSON.parse(run(autolinking, ["resolve", "--platform", expoPlatform, "--json"]));
      const community = JSON.parse(run(autolinking, ["react-native-config", "--platform", platform, "--json"]));
      const modules = expo.modules.map((m) => m.packageName).filter((name) => !OWN.test(name));
      return [
        ...Object.values(community.dependencies).map((dep) => dep.root),
        ...modules.map((name) => dirname(require.resolve(`${name}/package.json`))),
      ];
    }),
  ];
}

function fail(message) {
  throw new Error(message);
}

/** The first of these GitHub paths (`owner/repo/ref/file`) that exists, or null. A moving branch's file is said so. */
export async function fetchFirst(...paths) {
  for (const path of paths) {
    const response = await fetch(`https://raw.githubusercontent.com/${path}`);
    if (!response.ok) continue;
    if (/\/HEAD\//.test(path))
      console.error(`${path}: no file at the version's tag; took the default branch's, check it before committing`);
    return response.text();
  }
  return null;
}

/** The package's licence file, or null. */
export function localText(dir) {
  const file = readdirSync(dir).find((name) => /^(licen[cs]e|copying)(\.(md|txt))?$/i.test(name));
  return file ? readFileSync(join(dir, file), "utf8") : null;
}

/** Every licence file of a package, by name: `LICENSE`, `LICENSE-MIT`, `LICENSE_FONT`, `COPYING.txt`, … */
export function licenceFiles(dir) {
  const names = readdirSync(dir)
    .filter((name) => /^(licen[cs]e|copying)([-_.][\w.-]*)?$/i.test(name))
    .sort();
  return names.map((name) => readFileSync(join(dir, name), "utf8"));
}

/** A phrase only that licence's text holds, to tell which file is which; a sentence that only names the licence has none. */
export const PHRASES = {
  MIT: /Permission is hereby granted, free of charge/i,
  "Apache-2.0": /Apache License,?\s+Version 2\.0[\s\S]*TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION/i,
  ISC: /Permission to use, copy, modify, and\/or distribute this software/i,
  "BSD-3-Clause": /Redistribution and use in source and binary forms[\s\S]*Neither the name/i,
  "BSL-1.0": /Boost Software License - Version 1\.0/i,
  "OFL-1.1": /SIL OPEN FONT LICENSE\s+Version 1\.1/i,
};

/** Licences whose text names no copyright holder, so another package's copy is the same text. */
const STANDARD = ["Apache-2.0"];

/** The licences an SPDX expression requires all of ("MIT AND Apache-2.0"), or null for one licence or a choice (OR). */
export function conjunction(expression) {
  const inner = String(expression)
    .trim()
    .replace(/^\((.*)\)$/, "$1");
  const ids = inner.split(/\s+AND\s+/);
  if (ids.length === 1) return null;
  const odd = ids.find((id) => !/^[\w.+-]+$/.test(id));
  if (odd) throw new Error(`${expression}: only plain licences joined by AND are read, not ${odd}`);
  return ids;
}

/** The first of `texts` that is licence `id`'s, or undefined. */
function textOf(id, texts) {
  if (!PHRASES[id]) throw new Error(`no phrase to recognise ${id}'s text: add one to PHRASES`);
  return texts.find((text) => PHRASES[id].test(text));
}

/** Per STANDARD licence, a text of it from a package licensed under it alone: `entries` as `{ name, license, text }`. */
export function standardTexts(entries) {
  const sorted = [...entries].sort((a, b) => a.name.localeCompare(b.name, "en"));
  const standard = new Map();
  for (const id of STANDARD) {
    const source = sorted.find((e) => e.license === id && e.text && PHRASES[id].test(e.text));
    if (source) standard.set(id, source.text);
  }
  return standard;
}

/** A text as the list stores it: LF line ends, no trailing blanks, trimmed. */
export const normalise = (text) =>
  text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+$/gm, "")
    .trim();

/** One text holding each of `ids`' licence texts: the package's own `files`, else a STANDARD one from `standard`. */
export function conjunctionText(name, ids, files, standard) {
  const parts = new Map();
  for (const id of ids) {
    const text = textOf(id, files) ?? (STANDARD.includes(id) ? standard.get(id) : undefined);
    if (!text)
      throw new Error(`${name}: no ${id} text among its licence files${STANDARD.includes(id) ? " or the list's" : ""}`);
    parts.set(normalise(text), [...(parts.get(normalise(text)) ?? []), id]);
  }
  if (parts.size === 1) return [...parts.keys()][0];
  return [...parts].map(([text, covers]) => `${covers.join(", ")}\n\n${text}`).join("\n\n\n");
}

/** `owner/repo` of a GitHub address (`https://github.com/o/r.git`, `git@github.com:o/r`, `…/o/r/`), or null. */
export function githubRepo(url) {
  return url?.match(/github\.com[/:]([^/]+\/[^/#]+?)(\.git)?\/?$/)?.[1] ?? null;
}

/** `owner/repo` on GitHub, from package.json's repository field. */
function githubOf(pkg) {
  return githubRepo(typeof pkg.repository === "string" ? pkg.repository : pkg.repository?.url);
}

async function main() {
  const entries = new Map();
  for (const dir of new Set([...bundledPackageDirs(), ...nativePackageDirs()])) {
    const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
    if (OWN.test(pkg.name)) continue;
    const ids = conjunction(pkg.license);
    const text = ids ? null : localText(dir);
    entries.set(`${pkg.name}@${pkg.version}`, {
      name: pkg.name,
      version: pkg.version,
      license: pkg.license,
      github: githubOf(pkg),
      text,
      ids,
      dir,
    });
  }
  // Before any download: a borrowed standard text comes from a licence file on disk.
  const standard = standardTexts(entries.values());
  for (const entry of entries.values())
    if (entry.ids) entry.text = conjunctionText(entry.name, entry.ids, licenceFiles(entry.dir), standard);
  // Packages published without a licence file (several of Expo's) get their repo's: from a sibling package with one licence, else
  // from GitHub.
  const byRepo = new Map(
    [...entries.values()].filter((e) => e.github && e.text && !e.ids).map((e) => [e.github, e.text]),
  );
  for (const entry of entries.values()) {
    if (entry.text) continue;
    const { github, version } = entry;
    entry.text =
      github &&
      (byRepo.get(github) ??
        (await textFor(entry.name, version, `${github}/v${version}/LICENSE`, `${github}/HEAD/LICENSE`)));
    if (!entry.text) throw new Error(`${entry.name}@${version}: no licence text`);
  }
  for (const { name, version, license, text } of [...PODS, ...ANDROID_NATIVE]) {
    entries.set(name, { name, version, license, text: await joinedTextFor(name, version, ...[text].flat()) });
  }

  for (const { name, version, license, text } of FONTS)
    entries.set(name, { name, version, license, text: readFileSync(join(root, text), "utf8") });
  for (const entry of await windowsEntries()) entries.set(entry.name, entry);

  // The app's own licence first; equal texts are stored once.
  const own = {
    name: "Studium Autopilot",
    version: "",
    license: "MIT",
    text: readFileSync(join(root, "LICENSE"), "utf8"),
  };
  const texts = [];
  const packages = [own, ...[...entries.values()].sort((a, b) => a.name.localeCompare(b.name, "en"))].map(
    ({ name, version, license, text, windows }) => {
      const normalised = normalise(text);
      const index = texts.includes(normalised) ? texts.indexOf(normalised) : texts.push(normalised) - 1;
      return { name, version, license, text: index, ...(windows ? { windows: true } : {}) };
    },
  );
  const lines = (items) => items.map((item) => `  ${JSON.stringify(item)}`).join(",\n");
  writeFileSync(out, `{\n "packages": [\n${lines(packages)}\n ],\n "texts": [\n${lines(texts)}\n ]\n}\n`);
  console.log(`${out}: ${packages.length} packages, ${texts.length} distinct texts`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
