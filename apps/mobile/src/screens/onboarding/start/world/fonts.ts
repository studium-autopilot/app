import type { SkFont } from "@shopify/react-native-skia";

/** The faces of what is written on the ground, at any size: Vollkorn, and the system's in two weights. */
export type Typeface = "display" | "bold" | "regular";
export type WorldFonts = (face: Typeface, size: number) => SkFont;
