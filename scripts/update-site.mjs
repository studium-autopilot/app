#!/usr/bin/env node
// Adds a signed update (scripts/update-manifest.mjs) to the site that Cloudflare Pages serves as
// https://updates.studium-autopilot.de/, for every runtime whose app.config.ts points there (runtime 3 and older ask oracle):
//
//   node scripts/update-site.mjs <site dir> <update dir> <runtime>
//
// <site>/public is the whole site; scripts/update-pages.sh deploys it as one piece. It holds runtime-<n>/manifest.json, the
// current update's manifest; runtime-<n>/<id>/ with its files, and those of the update before it, for a device that
// read the old manifest a moment before the switch; and _headers, which gives each manifest the headers expo-updates needs, the
// signature among them. <site>/signatures/runtime-<n>.sig keeps each runtime's current signature, so _headers covers every runtime.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";

const [site, updateDir, runtime] = process.argv.slice(2);
if (!runtime) throw new Error("usage: update-site.mjs <site dir> <update dir> <runtime>");

const id = basename(updateDir);
const runtimeDir = join(site, "public", `runtime-${runtime}`);
const manifestFile = join(runtimeDir, "manifest.json");
const previous = existsSync(manifestFile) ? JSON.parse(readFileSync(manifestFile, "utf8")).id : undefined;

// The update's own manifest and signature stay out of its folder: devices only ever read the runtime's manifest.json.
const ownFiles = new Set(["manifest.json", "manifest.json.sig"].map((name) => resolve(updateDir, name)));
cpSync(updateDir, join(runtimeDir, id), { recursive: true, filter: (source) => !ownFiles.has(resolve(source)) });
writeFileSync(manifestFile, readFileSync(join(updateDir, "manifest.json")));
mkdirSync(join(site, "signatures"), { recursive: true });
writeFileSync(
  join(site, "signatures", `runtime-${runtime}.sig`),
  readFileSync(join(updateDir, "manifest.json.sig"), "utf8").trim(),
);

// Publishing the same update again keeps everything; otherwise only the new update and the one it replaces stay.
if (previous !== id) {
  for (const entry of readdirSync(runtimeDir, { withFileTypes: true })) {
    if (entry.isDirectory() && entry.name !== id && entry.name !== previous)
      rmSync(join(runtimeDir, entry.name), { recursive: true });
  }
}

// What scripts/update-host.py sends on oracle. Pages takes at most 100 rules and 2,000 characters a header, and a manifest
// without its signature is refused by every device, so going over stops here; a signature line is about 410 characters.
const rules = readdirSync(join(site, "signatures"))
  .filter((file) => /^runtime-[^/]+\.sig$/.test(file))
  .sort()
  .map((file) => {
    const signature = readFileSync(join(site, "signatures", file), "utf8").trim();
    return [
      `/${file.slice(0, -".sig".length)}/manifest.json`,
      "  content-type: application/json",
      "  cache-control: no-cache",
      "  expo-protocol-version: 1",
      "  expo-sfv-version: 0",
      `  expo-signature: ${signature}`,
    ].join("\n");
  });
const tooLong = rules.flatMap((rule) => rule.split("\n")).find((line) => line.length > 2000);
if (tooLong !== undefined) throw new Error(`_headers line of ${tooLong.length} characters: ${tooLong.slice(0, 60)}…`);
if (rules.length > 100) throw new Error(`${rules.length} runtimes, Pages takes 100 _headers rules`);
writeFileSync(join(site, "public/_headers"), `${rules.join("\n\n")}\n`);
console.log(previous && previous !== id ? `runtime ${runtime}: ${previous} → ${id}` : `runtime ${runtime}: ${id}`);
