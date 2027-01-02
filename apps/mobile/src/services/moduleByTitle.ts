import { titleKey, type ModuleCode, type ProgrammeCatalog } from "@studium-autopilot/core";

/**
 * For a title without a code of the student's catalog (checked before a foreign distinctive code, so a room number like "Raum H101"
 * never hides the module): the catalog module whose German or English title the course title contains as whole words, the longest
 * such title winning. A module whose courses have names of their own in Alma lists them (`ModuleFacts.courses`). Where the longest names more than one module (EcoBA's S311 and S312 share theirs), the course stays without
 * one: a guess would give one module's sessions to the other.
 */
export function moduleByTitle(catalog: ProgrammeCatalog): (title: string) => ModuleCode | null {
  const keys = catalog.modules
    .flatMap((module) =>
      [module.title, module.titleEn, ...(module.courses ?? [])].map((title) => {
        const key = titleKey(title);
        return { phrase: ` ${key} `, length: key.length, code: module.code };
      }),
    )
    .filter((entry) => entry.length >= 8)
    .sort((a, b) => b.length - a.length);
  return (title) => {
    const padded = ` ${titleKey(title)} `;
    const best = keys.find((entry) => padded.includes(entry.phrase));
    if (!best) return null;
    const tied = keys.filter((entry) => entry.length === best.length && padded.includes(entry.phrase));
    return tied.every((entry) => entry.code === best.code) ? best.code : null;
  };
}
