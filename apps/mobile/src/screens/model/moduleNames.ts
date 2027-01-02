/** How a module is named in rows and titles; plain functions, so they test without React Native. */
import {
  catalogModule,
  isStateExamDate,
  moduleShortName,
  type Exam,
  type ModuleCode,
  type ProgrammeCatalog,
} from "@studium-autopilot/core";

export function moduleTitle(catalog: ProgrammeCatalog, code: ModuleCode): string {
  return catalogModule(catalog, code)?.title ?? code;
}

/** Short name for tight spaces (week grid boxes), else the title: core's `moduleShortName`, which names it in the widgets too. */
export function moduleShort(catalog: ProgrammeCatalog, code: ModuleCode): string {
  return moduleShortName(catalog, code);
}

/** How a module is named wherever it is the page or a row: code and short name ("S100 Mathe"), the same everywhere. */
export function moduleLabel(catalog: ProgrammeCatalog, code: ModuleCode): string {
  const short = moduleShort(catalog, code);
  return short === code ? code : `${code} ${short}`;
}

/** An exam by its module; a state exam's days by their own title ("M1 schriftlich, 1. Tag"), since one exam has several. */
export function examLabel(
  catalog: ProgrammeCatalog,
  { moduleCode, event }: Pick<Exam, "moduleCode" | "event">,
): string {
  return moduleCode && !isStateExamDate(event) ? moduleLabel(catalog, moduleCode) : event.title;
}

/**
 * A module where it stands beside the week: as its boxes name it, so a button or a row next to them reads the same ("B180
 * Tutorium" stood under boxes that read "Jahresabschluss", review 17.11.). On an iPad code and short name ("S100 Mathe",
 * `moduleLabel`), on an iPhone, whose boxes carry no codes (`codes` false), the short name ("Mathe").
 */
export function weekModuleName(catalog: ProgrammeCatalog, code: ModuleCode, codes: boolean): string {
  return codes ? moduleLabel(catalog, code) : moduleShort(catalog, code);
}

/**
 * The title of a module's screen other than its page: what it is, then the code ("Lernplan S100"). Only the module's page reads
 * "S100 Mathe", so three screens with the same title can't be told apart in the back button and the history.
 */
export function moduleDetailTitle(kind: string, code: ModuleCode): string {
  return `${kind} ${code}`;
}

/** A deck's screen title: its own name, or "Karteikarten S100" when the name only repeats its module's (see `moduleDetailTitle`). */
export function deckTitle(catalog: ProgrammeCatalog, deck: { title: string; moduleCode: ModuleCode | null }): string {
  const code = deck.moduleCode;
  if (!code) return deck.title;
  const key = (text: string) => text.trim().replace(/\s+/g, " ").toLowerCase();
  const names = new Set(
    [
      code,
      moduleShort(catalog, code),
      moduleTitle(catalog, code),
      moduleLabel(catalog, code),
      `${code} ${moduleTitle(catalog, code)}`,
    ].map(key),
  );
  return names.has(key(deck.title)) ? moduleDetailTitle("Karteikarten", code) : deck.title;
}
