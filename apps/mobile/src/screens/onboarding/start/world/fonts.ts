import type { SkFont } from "@shopify/react-native-skia";

/** The faces of what is written on the ground, at any size: Vollkorn, and the system's in two weights. */
export type Typeface = "display" | "bold" | "regular";
/** The system's own face by the name Skia finds it under: on Android it knows no "System", and draws nothing at all in it. */
export const systemFace = (os: string): string => (os === "android" ? "sans-serif" : "System");
export type WorldFonts = (face: Typeface, size: number) => SkFont;
