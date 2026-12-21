import { Redirect } from "expo-router";
import type { ComponentType } from "react";

/**
 * Isolated component library gallery (`/debug-ui`, optionally `?part=tokens|primitives|rows|chrome|charts` and
 * `?colourSet=obsidian|app`). Only debug / screenshot builds contain the screen (`EXPO_PUBLIC_SA_DEBUG=1`): in every release
 * build Metro folds the condition and leaves the require, and everything only this screen imports, out of the bundle.
 */
const Screen: ComponentType =
  process.env.EXPO_PUBLIC_SA_DEBUG === "1"
    ? // eslint-disable-next-line @typescript-eslint/no-require-imports -- conditional require keeps debug gallery out of release bundles
      (require("../src/debug/ComponentGalleryScreen") as { default: ComponentType }).default
    : () => <Redirect href="/" />;

export default Screen;
