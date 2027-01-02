/**
 * How each platform's devices ask the update site: the expo-platform they send and the user agent the platform gives the app's
 * requests, since expo-updates sets none. Cloudflare's Browser Integrity Check, which Pages runs and nobody can switch off, answers
 * some default agents with 403 or a challenge page, so a script that asks the site as a device (`update-check.mjs`,
 * `release-sources.mjs`) asks with these.
 */
export const PLATFORMS = {
  // iOS's default: the app's CFBundleName, percent-encoded, and build number, then CFNetwork's and Darwin's versions (iOS 18).
  ios: { name: "iOS", userAgent: "Studium%20Autopilot/4 CFNetwork/1568.100.1 Darwin/24.0.0" },
  // OkHttp's default, `okhttp/<version>`: expo-updates downloads with OkHttp 4.9.2 (its build.gradle, React Native's too).
  android: { name: "Android", userAgent: "okhttp/4.9.2" },
  // The Windows app's own (packages/uni's `userAgent`), which asks for fixes of its page (apps/desktop/src/main/pageUpdate).
  windows: { name: "Windows", userAgent: "StudiumAutopilot/2.0.0-windows (+https://github.com/studium-autopilot)" },
};

/** The headers of a device's manifest request (Expo Updates protocol 1), without the user agent. */
export const manifestHeaders = (platform) => ({
  "expo-platform": platform,
  "expo-protocol-version": "1",
  accept: "application/expo+json;q=0.9, application/json;q=0.8",
});
