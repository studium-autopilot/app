/**
 * Heute's "Lernen" tile: a time or a count is a value in the serif, as ECTS's ("2 Std. 35 Min." stood in the sans while
 * "25 Min." stood in the serif); words ("nichts eingeplant") are a title. A number stays with its unit: "2 Std." and "35 Min."
 * each keep to one line.
 */
export function learnTileText(text: string): { value: string } | { title: string } {
  return /^\d/.test(text) ? { value: text.replace(/(\d) /g, "$1 ") } : { title: text };
}
