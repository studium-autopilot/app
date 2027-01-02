// Packs a checkout's dist/ as the install check's copy (unpacked, takes launch switches). Two outputs: release fuses, and one whose
// --inspect fuse is on, so Playwright can stand in for the shell and record the window. Nothing is installed or uploaded.
import { createRequire } from "node:module"; import { pathToFileURL } from "node:url"; import { join } from "node:path"; import { rmSync } from "node:fs";
const [root, out, inspect] = process.argv.slice(2); const here = join(root, "apps/desktop");
const { build, Platform } = createRequire(join(here, "package.json"))("electron-builder");
const { checkConfig, NO_SIGNING_SEARCH } = await import(pathToFileURL(join(here, "scripts/installer.mjs")).href);
Object.assign(process.env, NO_SIGNING_SEARCH); rmSync(out, { recursive: true, force: true });
const config = checkConfig({ version: "1.0.11", commit: "evidence", icon: join(root, "apps/mobile/assets/icon.png"), include: join(here, "installer.nsh"), output: out }, out);
if (inspect) config.electronFuses = { ...config.electronFuses, enableNodeCliInspectArguments: true };
await build({ projectDir: here, targets: Platform.WINDOWS.createTarget(), config, publish: "never" }); console.log("packed", out);
