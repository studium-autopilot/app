import type { Palette } from "./palette";

/** Semantic text colours every `Txt` and row end may take. */
export type TextTone = keyof Pick<
  Palette,
  "text" | "muted" | "faint" | "accentText" | "onAccent" | "onSelection" | "good" | "warn" | "bad" | "info"
>;

/** Semantic state tone for pills, row state words, and badges. */
export type Tone = "good" | "warn" | "bad" | "info" | "accent" | "neutral";

/** A state's colour as text: compact rows write states as coloured words in the meta line instead of pills. */
export const TONE_TEXT: Readonly<Record<Tone, TextTone>> = {
  good: "good",
  warn: "warn",
  bad: "bad",
  info: "info",
  accent: "accentText",
  neutral: "muted",
};
