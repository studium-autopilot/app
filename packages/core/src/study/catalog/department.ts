/**
 * The departments a programme catalog belongs to. Central data can carry department-scoped exam periods (`semester.json`) and
 * source groups (`quellen.json`); legacy v1 files without `fachbereich` speak for `CENTRAL_DEPARTMENT` (`wiwi`). In a degree
 * made of parts, every part's non-null department counts (e.g. a Nebenfach BWL next to a Hauptfach of another department).
 */
import type { ProgrammeCatalog } from "../rules/types";

export const CENTRAL_DEPARTMENT = "wiwi";

/** Every non-null department of `catalog`, including all parts of a composed degree. */
export function departmentsOf(catalog: Pick<ProgrammeCatalog, "department" | "composition">): ReadonlySet<string> {
  const departments = new Set<string>();
  if (catalog.department !== null) departments.add(catalog.department);
  for (const part of catalog.composition?.parts ?? []) {
    if (part.department !== null) departments.add(part.department);
  }
  return departments;
}

export function inCentralDepartment(catalog: Pick<ProgrammeCatalog, "department" | "composition">): boolean {
  return departmentsOf(catalog).has(CENTRAL_DEPARTMENT);
}
