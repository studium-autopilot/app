import type { SkFont } from "@shopify/react-native-skia";

/** The faces of what is written on the ground, at any size: Vollkorn, and the system's in two weights. */
export type Typeface = "display" | "bold" | "regular";
/** The system's own face by the name Skia finds it under: on Android it knows no "System", and draws nothing at all in it. */
export const systemFace = (os: string): string => (os === "android" ? "sans-serif" : "System");
export type WorldFonts = (face: Typeface, size: number) => SkFont;
/** What is written on the programmes' keys, in hundredths of a unit. */
export const ROW_TYPE = {
  large: { face: "display", size: 32 },
  small: { face: "display", size: 27 },
  fine: { face: "display", size: 22 },
  degree: { face: "bold", size: 18 },
  meta: { face: "regular", size: 18 },
  label: { face: "bold", size: 18 },
} as const satisfies Record<string, { face: Typeface; size: number }>;
