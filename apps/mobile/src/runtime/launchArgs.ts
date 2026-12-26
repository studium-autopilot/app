import { isIsoDate, type IsoDate } from "@studium-autopilot/core";
import type { DemoNetwork } from "@studium-autopilot/demo";
import { Platform, Settings } from "react-native";
import { launchNetwork } from "./launchNetwork";

export interface LaunchArgs {
  /** `-saDemo 1`: a fresh install signs in to the demo university (simulator screenshots). */
  demo: boolean;
  /** `-saRoute /termine`: the screen to open after start. */
  route: string | null;
  /** `-saDate 2027-02-08`: the app's clock runs on that day (`clockOn`), the demo world with it, e.g. Heute in the exam season. */
  date: IsoDate | null;
  /** `-saNetwork outside` or `offline`: where the demo device is after its first sync (`AppStoreDeps.demoNetwork`). */
  network: DemoNetwork | null;
  /**
   * `-saConnector text-off`: the AI connector is the web harness's stand-in in that state (`native/webConnector.ts`), so the
   * KI-Assistent guide's pages after a link can be shot on a simulator, which has no App Attest. iOS screenshot builds only.
   */
  connector?: string;
  /** `-saDesign blatt` or `umschlag`: the design of the first start on trial (`screens/onboarding/startDesign.ts`). */
  design?: string;
}

/**
 * Launch arguments land in NSUserDefaults' argument domain for this launch only; React Native's `Settings` reads them. Only
 * simulator screenshot builds read them (EXPO_PUBLIC_SA_DEBUG=1); in every other build Metro folds the check and drops the rest.
 */
export function readLaunchArgs(): LaunchArgs {
  if (process.env.EXPO_PUBLIC_SA_DEBUG === "1" && Platform.OS === "ios") {
    const demo = Settings.get("saDemo") as unknown;
    const route = Settings.get("saRoute") as unknown;
    const date = Settings.get("saDate") as unknown;
    const connector = Settings.get("saConnector") as unknown;
    const design = Settings.get("saDesign") as unknown;
    return {
      demo: demo === 1 || demo === "1" || demo === true || demo === "YES",
      route: typeof route === "string" && route.startsWith("/") ? route : null,
      date: isIsoDate(date) ? date : null,
      network: launchNetwork(Settings.get("saNetwork") as unknown),
      ...(typeof connector === "string" ? { connector } : {}),
      ...(typeof design === "string" ? { design } : {}),
    };
  }
  return { demo: false, route: null, date: null, network: null };
}
