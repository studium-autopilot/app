import type { AmountUnit, ModuleFacts, Term } from "@studium-autopilot/core";
import { assessment, joinParts, moduleAmount } from "../../ui/text";

const TERMS: Readonly<Record<Term, string>> = { winter: "WS", summer: "SS" };
const LANGUAGES: Readonly<Record<"de" | "en", string>> = { de: "Deutsch", en: "Englisch" };

/** A module's amount in the degree's unit, semester, terms, exam and language as one line; without its terms while it is running. */
export function factLine(module: ModuleFacts, running: boolean, unit: AmountUnit = "ects"): string {
  return joinParts(
    moduleAmount(module.ects, unit),
    module.recommendedSemester > 0 ? `${module.recommendedSemester}. FS` : null,
    !running && module.offered.length
      ? module.offered.map((term) => TERMS[term]).join(" und ") + (module.everySecondYear ? " alle zwei Jahre" : "")
      : null,
    assessment(module.assessment),
    module.languages.length && module.languages.join() !== "de"
      ? module.languages.map((language) => LANGUAGES[language]).join(" und ")
      : null,
    module.graded || /\bunbenotet\b/i.test(module.assessment) ? null : "unbenotet",
  );
}
