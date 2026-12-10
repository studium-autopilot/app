/**
 * The selection bar's line above a list in selection mode: how many are chosen, or what to do while none is: a tap on iOS, by
 * mouse or keyboard in the Windows app (`desktop`).
 */
export const selectionLine = (chosen: number, desktop: boolean): string =>
  chosen ? `${chosen} ausgewählt` : desktop ? "Unterlagen auswählen" : "Unterlagen antippen";
