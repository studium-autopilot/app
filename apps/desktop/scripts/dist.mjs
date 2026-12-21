/**
 * Builds the Windows installer (docs/desktop.md › Installer) from the checked-out commit: refuses a working tree with any change
 * or untracked file, and a tracked file flagged so that `git status` hides its changes, so the installer is exactly one commit. Builds the main process, preload and web export (`build.mjs --web`),
 * then the unsigned NSIS installer into `artifacts/desktop/` (git-ignored), and prints its path, size and sha256. Then the install
 * check's copy of it: the same export and configuration with the main process built as `--check`, unpacked into
 * `artifacts/desktop-check/win-unpacked`, never an installer and never passed on (`install-check.mjs`).
 * Not in CI: electron-builder downloads Electron and NSIS on first use, and the whole build takes minutes.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, rmSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build as buildInstaller, Platform } from "electron-builder";
import { NO_SIGNING_SEARCH, appVersion, builderConfig, checkConfig, prepareRelease } from "./installer.mjs";

const here = dirname(dirname(fileURLToPath(import.meta.url)));
const root = join(here, "..", "..");

const git = (...args) => {
  const result = spawnSync("git", args, { cwd: root, encoding: "utf8" });
  if (result.status !== 0) throw new Error(`git ${args.join(" ")}: ${result.stderr.trim()}`);
  return result.stdout;
};

const release = prepareRelease({ git, env: process.env });
if (!release.build) {
  for (const line of release.lines) console.error(`dist: ${line}`);
  process.exit(1);
}
const { commit, env } = release;
Object.assign(process.env, NO_SIGNING_SEARCH);
const version = appVersion(readFileSync(join(root, "apps/mobile/app.config.ts"), "utf8"));
console.log(`dist: Studium Autopilot ${version} from ${commit}`);

const web = spawnSync(process.execPath, [join(here, "scripts/build.mjs"), "--web", "--release"], {
  env,
  stdio: "inherit",
});
if (web.status !== 0) process.exit(web.status ?? 1);

// `artifacts/` is ignored by git and the lint; `dist/` would end up inside the next installer.
const output = join(root, "artifacts", "desktop");
rmSync(output, { recursive: true, force: true });
const configArgs = {
  version,
  commit,
  icon: join(root, "apps/mobile/assets/icon.png"),
  include: join(here, "installer.nsh"),
  output,
};
const artifacts = await buildInstaller({
  projectDir: here,
  targets: Platform.WINDOWS.createTarget(),
  config: builderConfig(configArgs),
  publish: "never",
});

const installer = artifacts.find((path) => path.endsWith(".exe"));
if (!installer) throw new Error(`dist: no installer among ${artifacts.join(", ")}`);
const bytes = readFileSync(installer);
console.log(`dist: installer ${installer}`);
console.log(`dist: size ${(statSync(installer).size / 1024 / 1024).toFixed(1)} MB`);
console.log(`dist: sha256 ${createHash("sha256").update(bytes).digest("hex")}`);

// The install check's copy, from the same export: only the main process is built again, as `--check`.
const main = spawnSync(process.execPath, [join(here, "scripts/build.mjs"), "--check"], { env, stdio: "inherit" });
if (main.status !== 0) process.exit(main.status ?? 1);
const checkOutput = join(root, "artifacts", "desktop-check");
rmSync(checkOutput, { recursive: true, force: true });
await buildInstaller({
  projectDir: here,
  targets: Platform.WINDOWS.createTarget(),
  config: checkConfig(configArgs, checkOutput),
  publish: "never",
});
console.log(
  `dist: the install check's copy ${join(checkOutput, "win-unpacked")} (takes launch switches: never pass it on)`,
);
// `dist/main.cjs` back as the release, so nothing packed from `dist/` later (`dist:store`, by hand) takes the check's switches.
const back = spawnSync(process.execPath, [join(here, "scripts/build.mjs"), "--release"], { env, stdio: "inherit" });
if (back.status !== 0) process.exit(back.status ?? 1);
