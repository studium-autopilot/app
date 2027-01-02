/**
 * Puts `storeExtensions.mjs`'s `ROOT_FILES` into the package's root. electron-builder has no setting for it: it packs into `app` and
 * `assets` only. So its list of the tile images, which takes any place in the package, gets these files too. `storeCheck.mjs` refuses a
 * package without them, should an update of electron-builder stop asking for that list.
 */
import { createRequire } from "node:module";
import { join } from "node:path";
import { ROOT_FILES } from "./storeExtensions.mjs";

const require = createRequire(createRequire(import.meta.url).resolve("electron-builder"));

/** `folder`: `apps/desktop`. `target` is electron-builder's AppX target. */
export function packRootFiles(folder, target = require("app-builder-lib/out/targets/AppxTarget.js").default) {
  const own = target.computeUserAssets;
  target.computeUserAssets = async (...args) => {
    const assets = await own.apply(target, args);
    const more = ROOT_FILES.map(({ from, to }) => `"${join(folder, from)}" "${to}"`);
    return { ...assets, mappings: [...assets.mappings, ...more] };
  };
}
