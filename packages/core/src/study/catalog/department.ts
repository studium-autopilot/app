/**
 * The department the central data speak for. Its dates (the Fachbereich's groups of `quellen.json`), exam periods
 * (`semester.json`'s Prüfungsphasen, the Orientierungsprüfung's deadline) and contacts are the Fachbereich
 * Wirtschaftswissenschaft's; a student of another department's programme, or of one the app has no catalog for, gets the
 * university's and those of the modules they take. In a degree made of parts, a part of the department counts (a Nebenfach BWL
 * next to a Hauptfach of another department).
 */
import type { ProgrammeCatalog } from "../rules/types";

export const CENTRAL_DEPARTMENT = "wiwi";

export function inCentralDepartment(catalog: Pick<ProgrammeCatalog, "department" | "composition">): boolean {
  return (
    catalog.department === CENTRAL_DEPARTMENT ||
    (catalog.composition?.parts.some((part) => part.department === CENTRAL_DEPARTMENT) ?? false)
  );
}
