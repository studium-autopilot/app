/**
 * iOS's time to finish what began before the student left the app, and whether the background task runs in iOS's short app refresh
 * (`modules/background-time`). Null where there is none: Android and the web, and a binary from before runtime 11.
 */
import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";
import type { BackgroundTime } from "../services/backgroundHold";

interface BackgroundTimeModule {
  begin(): Promise<number>;
  end(id: number): Promise<void>;
  /** Seconds. */
  remaining(): Promise<number | null>;
  isAppRefresh(): boolean;
}

const native = () =>
  Platform.OS === "ios" ? requireOptionalNativeModule<BackgroundTimeModule>("BackgroundTime") : null;

export function nativeBackgroundTime(): BackgroundTime | null {
  const module = native();
  if (!module) return null;
  return {
    begin: () => module.begin(),
    end: (id) => module.end(id),
    remainingMs: async () => {
      const seconds = await module.remaining();
      return seconds === null ? null : seconds * 1000;
    },
  };
}

/** The background task runs in iOS's app refresh, which ends after 30 seconds. */
export const inAppRefresh = (): boolean => native()?.isAppRefresh() ?? false;
