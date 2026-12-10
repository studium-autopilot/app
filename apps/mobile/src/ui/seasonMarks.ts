/**
 * What the season card draws for a day and what its legend names. Every day's mark is one shape per kind, the legend's swatch the
 * same shape, and each stands on a halo of the card's colour, so it is seen alike on the card, a period's band, a registration
 * bar and today's line (review 05.12.: ticks through the band read as a barcode, and today's line hid an exam of the day).
 */
import type { ExamColours, MarkState, SeasonMark } from "./examSeason";
import type { SeasonLane } from "./seasonLanes";

export interface MarkLook {
  /** Diameter of the dot (side of the square), without its halo. */
  size: number;
  /** A square, not a dot: the module's other sitting, told from an interim test's ring by its shape, not its hue alone. */
  square: boolean;
  fill: string;
  edge: string;
  edgeWidth: number;
}

/** A written exam's dot is smaller: it no longer asks for anything. */
const WRITTEN_SHARE = 0.7;
/** A ring is a little larger than a dot, so its hollow still shows at a phone's size. */
const RING_GROWTH = 1;

/**
 * An exam to write a filled dot in the exam colour; an interim test a ring in the teaching colour; the module's other sitting a
 * hollow square in the exam colour, as it is no date of the student's (its thinned dot stood 1.4:1 on the band, review V2) and
 * a ring like the interim test's differed from it by hue alone (review 06.12.); a written exam a smaller dot in the faint colour;
 * a past one the student neither registered for nor has a result for a ring in the faint colour, told from the written by its
 * hollow (reviews X1, Y1).
 */
export function markLook(mark: { state: MarkState; interim: boolean }, c: ExamColours, card: string, dot: number, ring: number): MarkLook {
  if (mark.state === "past" || mark.state === "passed") return { size: Math.round(dot * WRITTEN_SHARE), square: false, fill: c.past, edge: c.past, edgeWidth: 0 };
  if (mark.state === "missed") return { size: dot, square: false, fill: card, edge: c.past, edgeWidth: ring };
  if (mark.state === "other") return { size: dot, square: true, fill: card, edge: c.exam, edgeWidth: ring };
  if (mark.interim) return { size: dot + RING_GROWTH, square: false, fill: c.interimFill, edge: c.interim, edgeWidth: ring };
  return { size: dot, square: false, fill: c.exam, edge: c.exam, edgeWidth: 0 };
}

/** The colour a mark is seen by: its ring where it has one, else its fill. */
export function markInk(look: MarkLook): string {
  return look.edgeWidth > 0 ? look.edge : look.fill;
}

export type LegendKind = "window" | "exam" | "interim" | "past" | "missed" | "other" | "estimated";

/**
 * What the lanes draw (`marks`, each lane's drawn marks), each kind once, in the order the season runs into it: windows, exams,
 * interim tests, the written, the past ones not registered for, the other sitting, estimates.
 */
export function legendKinds(lanes: readonly SeasonLane[], marks: readonly SeasonMark[] = lanes.flatMap((lane) => lane.marks)): LegendKind[] {
  const drawn: Record<LegendKind, boolean> = {
    window: lanes.some((lane) => lane.windows.length > 0),
    exam: marks.some((m) => m.state === "open" && !m.exam.interimTest),
    interim: marks.some((m) => m.state === "open" && m.exam.interimTest),
    past: marks.some((m) => m.state === "past" || m.state === "passed"),
    missed: marks.some((m) => m.state === "missed"),
    other: marks.some((m) => m.state === "other"),
    estimated: lanes.some((lane) => lane.period?.period.estimated || lane.windows.some((w) => w.estimated)),
  };
  return (["window", "exam", "interim", "past", "missed", "other", "estimated"] as const).filter((kind) => drawn[kind]);
}

/**
 * The legend's words. The other sitting's is "anderer Termin", never a sitting's name: "Nachholtermin" names a period, its lane
 * and its card (review 06.12.). A past exam not registered for is "vorbei": the student may have missed it or the app may not know
 * of a registration, and "vorbei" is true either way.
 */
export function legendLabel(kind: LegendKind): string {
  switch (kind) {
    case "window":
      return "Anmeldung";
    case "exam":
      return "Prüfung";
    case "interim":
      return "Zwischentest";
    case "past":
      return "geschrieben";
    case "missed":
      return "vorbei";
    case "other":
      return "anderer Termin";
    case "estimated":
      return "geschätzt";
  }
}
