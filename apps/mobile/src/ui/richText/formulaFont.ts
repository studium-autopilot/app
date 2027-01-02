import { Platform } from "react-native";

/**
 * Formulas are set in a book serif with a true italic, as in the lecture's own scripts, whatever the text around them is set in.
 */
export const FORMULA_FONT = Platform.select({
  ios: "Times New Roman",
  android: "serif",
  default: "Cambria Math, Cambria, Times New Roman, serif",
});

/**
 * How much wider its letters are than `formulaBox.ts` takes them to be, which is right for Times: Android's serif (Noto) is wider,
 * measured at 1.24 on a Galaxy. Rather too much than too little, since a formula taken for too wide only gets a line of its own.
 */
export const lettersWider = () => (Platform.OS === "android" ? 1.25 : 1);

/**
 * ∫ in em: how far its foot stands left of its head, and how much lower than ∑ it goes to stand on the axis. The iPhone's font has it
 * nearly upright and high on its line.
 */
export const INTEGRAL = Platform.OS === "ios" ? { slant: 0.08, drop: 0.14 } : { slant: 0.3, drop: 0 };
