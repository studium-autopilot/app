/**
 * Whether a programme is a Staatsexamen, by its id (`stex-…`), for a reader that has the id but no catalog (the connector): its
 * amounts are Leistungen, not ECTS (`AmountUnit`). The tests hold every catalog to it.
 */
export function isStateExam(programme: string): boolean {
  return programme.startsWith("stex-");
}
