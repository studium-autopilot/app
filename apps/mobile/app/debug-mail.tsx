import { Redirect } from "expo-router";
import type { ComponentType } from "react";

/**
 * The mail socket check (`-saRoute /debug-mail`): greetings, CAPABILITY and STARTTLS through the native module against the real
 * servers, without a login. Simulator screenshot builds only, as `debug-widgets.tsx` explains.
 */
const Screen: ComponentType =
  process.env.EXPO_PUBLIC_SA_DEBUG === "1"
    ? // eslint-disable-next-line @typescript-eslint/no-require-imports -- a conditional require is what keeps it out of release bundles
      (require("../src/debug/MailCheckScreen") as { default: ComponentType }).default
    : () => <Redirect href="/" />;

export default Screen;
