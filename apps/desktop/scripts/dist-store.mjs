/**
 * Builds the Microsoft Store package (docs/desktop.md) from the checked-out commit, as `dist.mjs` builds
 * the installer: refuses a working tree with any change, builds the release (`build.mjs --web --release`), then an unsigned AppX
 * with electron-builder, then unpacks it and checks it (`storeCheck.mjs`): the manifest's identity, version, language, minimum
 * Windows, Application Id, only `runFullTrust` and only the extensions of `storeExtensions.mjs`, with their programs; the tile images drawn from the icon (`tiles.mjs`) and no others; `app.asar`
 * holding only what the installer packs, with a `main.cjs` built as the release; the fuses; no signature and no update file.
 * Only then it copies the package to `artifacts/desktop/` and prints its path, size and sha256.
 *
 * Refuses while `storeIdentity.mjs` holds a placeholder. `--placeholder-identity` builds with the placeholder identity anyway, to
 * check the package's structure: its name says so, and it stays in `artifacts/desktop-store/`, never next to the installer.
 *
 *   node apps/desktop/scripts/dist-store.mjs [--placeholder-identity]
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { extractFile } from "@electron/asar";
import { FuseV1Options, getCurrentFuseWire } from "@electron/fuses";
import { build as buildPackage, Platform } from "electron-builder";
import { asarFiles, buildKinds } from "./checkCopy.mjs";
import { appVersion, builderConfig, FUSES, fuseStates, NO_SIGNING_SEARCH, prepareRelease } from "./installer.mjs";
import { identityProblems, PLACEHOLDER_IDENTITY, placeholdersLeft, storeConfig, storeVersion } from "./store.mjs";
import {
  assetProblems,
  helperProblems,
  manifestImages,
  manifestProblems,
  packedFileProblems,
  rootProblems,
} from "./storeCheck.mjs";
import { extensionsXml } from "./storeExtensions.mjs";
import { STORE_IDENTITY } from "./storeIdentity.mjs";
import { packRootFiles } from "./storeRoot.mjs";
import { buildReminders } from "./reminders.mjs";
import { tileSpecs, writeTiles } from "./tiles.mjs";
import { buildWidgets } from "./widgets.mjs";

const here = dirname(dirname(fileURLToPath(import.meta.url)));
const root = join(here, "..", "..");
const say = (line) => console.log(`dist:store: ${line}`);
const refuse = (lines) => {
  for (const line of lines) console.error(`dist:store: ${line}`);
  process.exit(1);
};

const placeholder = process.argv.includes("--placeholder-identity");
const identity = placeholder ? { ...PLACEHOLDER_IDENTITY, reservedName: STORE_IDENTITY.reservedName } : STORE_IDENTITY;
if (!placeholder) {
  const left = placeholdersLeft(STORE_IDENTITY);
  if (left.length > 0) {
    refuse([
      `the Store identity still has placeholders (${left.join(", ")}) in apps/desktop/scripts/storeIdentity.mjs.`,
      "Put in Philip's values from Partner Center (Product management › Product identity; step 8 of the research",
      "_privat/Windows Store path 2026-12-01.md) before building a package to submit.",
      "To check the package's structure meanwhile: npm run dist:store -- --placeholder-identity (never submitted).",
    ]);
  }
}
const wrong = identityProblems(identity);
if (wrong.length > 0) refuse(["apps/desktop/scripts/storeIdentity.mjs:", ...wrong.map((line) => `  ${line}`)]);

const git = (...args) => {
  const result = spawnSync("git", args, { cwd: root, encoding: "utf8" });
  if (result.status !== 0) throw new Error(`git ${args.join(" ")}: ${result.stderr.trim()}`);
  return result.stdout;
};
const release = prepareRelease({ git, env: process.env });
if (!release.build) refuse(release.lines);
const { commit, env } = release;
const version = appVersion(readFileSync(join(root, "apps/mobile/app.config.ts"), "utf8"));
say(
  `Studium Autopilot ${version} (package ${storeVersion(version)}) from ${commit}${placeholder ? ", PLACEHOLDER identity: not for submission" : ""}`,
);

// Unsigned: the Store signs it. electron-builder would sign with a certificate these name.
for (const name of ["CSC_LINK", "CSC_KEY_PASSWORD", "CSC_NAME", "WIN_CSC_LINK", "WIN_CSC_KEY_PASSWORD"])
  delete process.env[name];
Object.assign(process.env, NO_SIGNING_SEARCH);

const web = spawnSync(process.execPath, [join(here, "scripts/build.mjs"), "--web", "--release"], {
  env,
  stdio: "inherit",
});
if (web.status !== 0) process.exit(web.status ?? 1);

// `artifacts/` is ignored by git and the lint; `dist/` would end up inside the package.
const work = join(root, "artifacts", "desktop-store");
rmSync(work, { recursive: true, force: true });
const icon = join(root, "apps/mobile/assets/icon.png");
const assets = join(work, "build");
const tiles = writeTiles(icon, assets);
say(`${tiles.files.length} tile images drawn from ${icon}, background ${tiles.backgroundColor}`);
buildReminders();
await buildWidgets();
const extensions = join(work, "extensions.xml");
writeFileSync(extensions, extensionsXml(), "utf8");
const config = storeConfig({
  version,
  commit,
  icon,
  output: join(work, "out"),
  assets,
  extensions,
  identity,
  placeholder,
  backgroundColor: tiles.backgroundColor,
});
packRootFiles(here);
const built = await buildPackage({
  projectDir: here,
  targets: Platform.WINDOWS.createTarget(),
  config,
  publish: "never",
});
const appx = built.find((path) => path.endsWith(".appx"));
if (!appx) throw new Error(`dist:store: no package among ${built.join(", ")}`);

// Windows' own tar reads zip, which an AppX is.
const unpacked = join(work, "unpacked");
mkdirSync(unpacked, { recursive: true });
const tar = spawnSync(
  join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe"),
  ["-xf", appx, "-C", unpacked],
  { stdio: "inherit" },
);
if (tar.status !== 0) refuse([`unpacking ${appx} failed`]);
// A package stores its file names percent-encoded (`Studium%20Autopilot.exe`), as makeappx writes them; tar keeps them so.
// A name whose `%` escapes nothing (a literal `%` the package kept) stays as it is.
const decodeName = (name) => {
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
};
const decodeNames = (folder) => {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const decoded = decodeName(entry.name);
    if (decoded !== entry.name) renameSync(join(folder, entry.name), join(folder, decoded));
    if (entry.isDirectory()) decodeNames(join(folder, decoded));
  }
};
decodeNames(unpacked);
const problems = [];
const manifest = readFileSync(join(unpacked, "AppxManifest.xml"), "utf8");
problems.push(...manifestProblems(manifest, { identity, version, backgroundColor: tiles.backgroundColor }));
problems.push(
  ...helperProblems(readdirSync(join(unpacked, "app"), { recursive: true }).map((file) => file.replaceAll("\\", "/"))),
);
problems.push(...rootProblems(readdirSync(unpacked)));
const packed = new Map(
  readdirSync(join(unpacked, "assets")).map((file) => [file, readFileSync(join(unpacked, "assets", file))]),
);
const generated = new Map(tiles.files.map((path) => [basename(path), readFileSync(path)]));
problems.push(...assetProblems({ packed, generated, specs: tileSpecs(), named: manifestImages(manifest) }));
const asar = join(unpacked, "app", "resources", "app.asar");
const files = [...asarFiles(asar).keys()];
problems.push(
  ...packedFileProblems(files, builderConfig({ version, commit, icon, include: null, output: work }).files),
);
const kinds = buildKinds(extractFile(asar, "dist/main.cjs").toString("utf8"));
if (kinds.join() !== "release") problems.push(`main.cjs is built as ${JSON.stringify(kinds)}, not the release`);
const wire = await getCurrentFuseWire(join(unpacked, "app", "Studium Autopilot.exe"));
const fuses = Object.fromEntries(
  Object.entries(fuseStates(FUSES)).map(([name]) => [
    name,
    wire[FuseV1Options[name]] === 49 ? "on" : wire[FuseV1Options[name]] === 48 ? "off" : "absent",
  ]),
);
for (const [name, state] of Object.entries(fuseStates(FUSES)))
  if (fuses[name] !== state) problems.push(`fuse ${name} ${fuses[name]}, not ${state}`);
for (const name of ["AppxSignature.p7x", "app/resources/app-update.yml"])
  if (existsSync(join(unpacked, name))) problems.push(`the package has ${name}`);
if (problems.length > 0)
  refuse(["the package isn't as store.mjs describes it:", ...problems.map((line) => `  ${line}`)]);
say(
  `checked ${unpacked}: manifest, ${packed.size} images, ${files.length} files in app.asar, main.cjs built as release, ${Object.keys(fuses).length} fuses as set, unsigned`,
);

let result = appx;
if (!placeholder) {
  const shipped = join(root, "artifacts", "desktop");
  mkdirSync(shipped, { recursive: true });
  result = join(shipped, basename(appx));
  copyFileSync(appx, result);
}
say(`package ${result}${placeholder ? " (placeholder identity: never submit it)" : ""}`);
say(`size ${(statSync(result).size / 1024 / 1024).toFixed(1)} MB`);
say(`sha256 ${createHash("sha256").update(readFileSync(result)).digest("hex")}`);
