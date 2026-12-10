import { Redirect } from "expo-router";
import type { ComponentType } from "react";

/**
 * Widget screenshots (`-saRoute /debug-widgets?part=widgets`). Only simulator screenshot builds contain the screen
 * (EXPO_PUBLIC_SA_DEBUG=1, set by scripts/mac-build-sim.sh): in every other build Metro folds the condition and leaves the
 * require, and everything only that screen imports, out of the bundle. The check has to be written here, at the require.
 */
const Screen: ComponentType =
  process.env.EXPO_PUBLIC_SA_DEBUG === "1"
    ? // eslint-disable-next-line @typescript-eslint/no-require-imports -- a conditional require is what keeps it out of release bundles
      (require("../src/debug/WidgetPreviewScreen") as { default: ComponentType }).default
    : () => <Redirect href="/" />;

export default Screen;
