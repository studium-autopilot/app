import { File, Paths } from "expo-file-system";

/**
 * Simulator screenshot builds only (EXPO_PUBLIC_SA_DEBUG=1): tells scripts/mac-sim-run.sh that the launched screen has drawn, so
 * the shot is taken then instead of after a fixed wait. The run deletes Library/Caches/sa-ready before each launch and waits for
 * it to appear. Written two frames after the call, when the screen's first layout has been painted.
 */
export function signalScreenshotReady(): void {
  if (process.env.EXPO_PUBLIC_SA_DEBUG !== "1") return;
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      try {
        const file = new File(Paths.cache, "sa-ready");
        if (!file.exists) file.create();
        file.write("ready");
      } catch {
        // Only the screenshot run reads it, and it falls back to a fixed wait.
      }
    }),
  );
}
