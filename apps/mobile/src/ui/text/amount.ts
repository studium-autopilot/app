/**
 * What a degree's amounts are called: ECTS, or in a Staatsexamen the Leistungen (`AmountUnit`). Every text that says an amount of
 * the student's own programme takes its words from here, so none prints "ECTS" where the regulations know none.
 */
import type { AmountUnit } from "@studium-autopilot/core";
import { decimal } from "./format";

const WORDS: Readonly<Record<AmountUnit, { one: string; many: string; none?: string; complete: string }>> = {
  ects: { one: "ECTS", many: "ECTS", complete: "alle ECTS erreicht" },
  proof: { one: "Leistung", many: "Leistungen", none: "keine Leistung", complete: "alle Leistungen erbracht" },
};

/** The unit's name over or behind a number, or behind what it is `of`: "ECTS", "Leistungen", "0 / 1 Leistung". */
export const unitName = (unit: AmountUnit, of?: number): string => WORDS[unit][of === 1 ? "one" : "many"];

/** "6 ECTS", "4,5 ECTS"; "1 Leistung", "26 Leistungen", "keine Leistung". */
export function amount(value: number, unit: AmountUnit): string {
  const { one, many, none } = WORDS[unit];
  if (value === 0 && none) return none;
  return `${decimal(value)} ${value === 1 ? one : many}`;
}

/** A module's own amount; null where it counts for none (a lecture of a Staatsexamen), so its row says nothing. */
export function moduleAmount(value: number, unit: AmountUnit): string | null {
  return value === 0 && WORDS[unit].none ? null : amount(value, unit);
}

/** Once everything the degree asks for is done. */
export const completeText = (unit: AmountUnit): string => WORDS[unit].complete;
