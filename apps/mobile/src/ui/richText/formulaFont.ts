import { Platform } from "react-native";

/**
 * Formulas are set in a book serif with a true italic, as in the lecture's own scripts, whatever the text around them is set in.
 */
export const FORMULA_FONT = Platform.select({
  ios: "Times New Roman",
  android: "serif",
  default: "Cambria Math, Cambria, Times New Roman, serif",
});
