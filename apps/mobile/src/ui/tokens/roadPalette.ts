/**
 * The colours of the first start's road (`screens/onboarding/start/world`): what its keys and tiles are lit and shaded with. Their
 * own colours are the theme's.
 */
export const ROAD = {
  /** The mark's own blue: today, until the student's modules bring theirs. */
  today: { light: "#2763ba", dark: "#3f74c9" },
  todayDeep: "#0b1a33",
  /** What a side darkens towards. */
  deep: { light: "#64502f", dark: "#0a0806" },
  /** What a dark page's keys are lit with. */
  lamp: "#fff1dc",
  light: "#ffffff",
  lightSoft: "rgba(255,255,255,0.78)",
  shadow: { light: "rgba(84,58,16,0.26)", dark: "rgba(0,0,0,0.62)" },
  due: { light: { top: "#e9a93c", ink: "#2a1a04" }, dark: { top: "#b97a24", ink: "#fff6ea" } },
  exam: { light: { top: "#c4524a", ink: "#fff6ea" }, dark: { top: "#a3453d", ink: "#fff6ea" } },
} as const;
