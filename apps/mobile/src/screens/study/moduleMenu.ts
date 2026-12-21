export type ModuleMenuChoice = "select" | "add" | "refresh" | "status" | "ilias" | "alma";

export const MODULE_MENU_LABEL: Readonly<Record<ModuleMenuChoice, string>> = {
  select: "Unterlagen auswählen",
  add: "Datei hinzufügen",
  refresh: "Aktualisieren",
  status: "Status ändern",
  ilias: "In ILIAS öffnen",
  alma: "In Alma öffnen",
};

/**
 * What the module page's ⋯ menu offers, in its order: what a student does with the Unterlagen first (selecting files only where
 * the module has any; adding an own file and refreshing always), then the module's status, which the page shows as a word, and
 * last the ways out: its course in ILIAS and its page in Alma, each only where the module has one.
 */
export function moduleMenu(has: { files: boolean; ilias: boolean; alma: boolean }): ModuleMenuChoice[] {
  return [
    ...(has.files ? (["select"] as const) : []),
    "add",
    "refresh",
    "status",
    ...(has.ilias ? (["ilias"] as const) : []),
    ...(has.alma ? (["alma"] as const) : []),
  ];
}
