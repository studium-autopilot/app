import { describe, expect, it } from "vitest";
import type { DeviceSettings } from "../state/store";
import { luminance } from "./colour";
import { lookOf, PALETTES, type ColourSet, type Scheme } from "./theme";
import { statusBarStyle, windowColorScheme } from "./systemAppearance";

const APPEARANCES: readonly DeviceSettings["appearance"][] = ["system", "light", "dark"];
const DEVICES: readonly Scheme[] = ["light", "dark"];
const COLOUR_SETS: readonly ColourSet[] = ["obsidian", "app"];

/** What `useColorScheme` reports once the windows carry `windowColorScheme`: the student's choice, or the device's own. */
function pageScheme(appearance: DeviceSettings["appearance"], device: Scheme): Scheme {
  const window = windowColorScheme(appearance);
  return window === "unspecified" ? device : window;
}

describe("Darstellung on the windows", () => {
  it("hands Hell and Dunkel to the windows and Automatisch back to the device", () => {
    expect(APPEARANCES.map(windowColorScheme)).toEqual(["unspecified", "light", "dark"]);
  });
});

describe.each(APPEARANCES)("the status bar with Darstellung %s", (appearance) => {
  it.each(DEVICES.flatMap((device) => COLOUR_SETS.map((set) => [device, set] as const)))(
    "on a %s device, colour set %s, stands out from the page",
    (device, set) => {
      const scheme = pageScheme(appearance, device);
      const page = PALETTES[lookOf(scheme, set)].bg;
      expect(statusBarStyle(scheme)).toBe(luminance(page) > 0.5 ? "dark" : "light");
    },
  );
});

describe("the 18.11. screenshot: Hell on a dark iPad", () => {
  it("draws the status bar dark on the light page", () => {
    expect(statusBarStyle(pageScheme("light", "dark"))).toBe("dark");
  });

  it("and light on a dark page for Dunkel on a light iPad", () => {
    expect(statusBarStyle(pageScheme("dark", "light"))).toBe("light");
  });
});
