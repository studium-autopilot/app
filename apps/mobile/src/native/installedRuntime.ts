import * as Updates from "expo-updates";
import { Platform } from "react-native";

/** The binary the app runs in: its platform and the `runtimeVersion` it was built with. */
export interface InstalledRuntime {
  os: string;
  /** Null where there is none: the web export, the Windows app, a build without expo-updates' config. */
  runtime: string | null;
}

/** The binary's platform and runtime, as expo-updates embedded it. */
export const installedRuntime = (): InstalledRuntime => ({ os: Platform.OS, runtime: Updates.runtimeVersion ?? null });
