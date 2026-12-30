import { textScale } from "../../ui";
import { textWidth } from "../../ui/text/textWidth";
import { TYPE } from "../../ui/tokens/theme";

/** Digits of one width run wider in SF Pro than its usual ones, which `textWidth` knows. */
const TABULAR = 1.1;

/** The width of the agenda's days: "30.12." on one line, so every list's names start on one line. */
export function dateColumn(fontScale: number): number {
  return Math.ceil(textWidth("30.12.", "semibold", TYPE.dense * textScale("denseTitle", fontScale)) * TABULAR);
}
