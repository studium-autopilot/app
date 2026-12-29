/** A module as a word in Notion's columns, the same in every part: "B180 Jahresabschluss", and back to its code. */
import { catalogModule, type ModuleCode, type ProgrammeCatalog } from "@studium-autopilot/core";
import { optionOf } from "@studium-autopilot/notion";

export interface ModuleLabels {
  all: readonly string[];
  nameOf(code: ModuleCode): string;
  /** Undefined for a word the app didn't give. */
  codeOf(label: string | undefined): ModuleCode | undefined;
}

export function moduleLabels(catalog: ProgrammeCatalog): ModuleLabels {
  const nameOf = (code: ModuleCode) => {
    const title = catalogModule(catalog, code)?.title;
    return optionOf(title === undefined ? code : `${code} ${title}`);
  };
  const codes = new Map(catalog.modules.map(({ code }) => [nameOf(code), code]));
  return {
    all: [...codes.keys()],
    nameOf,
    // A module of another programme goes by its code alone.
    codeOf: (label) =>
      label === undefined ? undefined : (codes.get(label) ?? (/^\S+$/.test(label) ? (label as ModuleCode) : undefined)),
  };
}
