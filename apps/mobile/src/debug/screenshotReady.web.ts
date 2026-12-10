/** Web harness only: `scripts/web-shot.mjs` waits for `html[data-sa-ready]`, set two frames after the screen's first layout. */
export function signalScreenshotReady(): void {
  requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.setAttribute("data-sa-ready", "1")));
}
