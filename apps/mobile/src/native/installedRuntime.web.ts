import type { InstalledRuntime } from "./installedRuntime";
import { desktopScreens } from "./desktopPlatform.web";

/**
 * The web export has no binary and no runtime. Only the web harness's `?saRuntime=<n>` (`scripts/web-shot.mjs --runtime`) makes
 * the page an iOS binary of that runtime, read once as the page loads (the router changes the address later), so Heute's App
 * Store card can be shown. Never in the Windows app, nor with its screens (`desktopScreens`): a student's app never takes it from
 * its address.
 */
const asked = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("saRuntime") : null;

export const installedRuntime = (): InstalledRuntime =>
  asked !== null && !desktopScreens() ? { os: "ios", runtime: asked } : { os: "web", runtime: null };
