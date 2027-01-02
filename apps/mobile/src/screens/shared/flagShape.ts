/** The flags of the river in small, as a row's date block: the shape says the kind, as on the water. */

/** Room for the pole and its knob left of and above the cloth. */
export const POLE = 3;
/** How deep a pennant's tip or a swallowtail's cut goes. */
const TIP = 8;

export type FlagShape = "pennant" | "swallowtail" | "banner";

/** A deadline a pennant, an exam a swallowtail, anything else a plain banner. */
export function flagShape(kind: string): FlagShape {
  return kind === "exam" ? "swallowtail" : kind === "deadline" ? "pennant" : "banner";
}

/** The cloth `width` × `height` points; its text keeps clear of the tip (`clothText`). */
export function clothOf(shape: FlagShape, width: number, height: number): string {
  const [left, right, top, bottom] = [POLE, width, POLE, POLE + height];
  const middle = top + height / 2;
  if (shape === "banner") return `M${left} ${top}H${right - TIP / 2}V${bottom}H${left}Z`;
  return shape === "pennant"
    ? `M${left} ${top}H${right - TIP}L${right} ${middle}L${right - TIP} ${bottom}H${left}Z`
    : `M${left} ${top}H${right}L${right - TIP + 2} ${middle}L${right} ${bottom}H${left}Z`;
}

/** The width the date has on the cloth. */
export const clothText = (width: number): number => width - POLE - TIP + 2;
