import type { ModuleFacts, Term } from "@studium-autopilot/core";
import { assessment, ects, joinParts } from "../../ui/text";

const TERMS: Readonly<Record<Term, string>> = { winter: "WS", summer: "SS" };
const LANGUAGES: Readonly<Record<"de" | "en", string>> = { de: "Deutsch", en: "Englisch" };

/** A module's ECTS, semester, terms, exam and language as one line; while it is running without its terms, unless it runs only every second year. */
export function factLine(module: ModuleFacts, running: boolean): string {
  return joinParts(
    ects(module.ects),
    module.recommendedSemester > 0 ? `${module.recommendedSemester}. FS` : null,
    // A running module's term is no news, unless it comes back only after two years: who postpones it has to know.
    (!running || module.everySecondYear) && module.offered.length
      ? module.offered.map((term) => TERMS[term]).join(" und ") + (module.everySecondYear ? " alle zwei Jahre" : "")
      : null,
    assessment(module.assessment),
    module.languages.length && module.languages.join() !== "de"
      ? module.languages.map((language) => LANGUAGES[language]).join(" und ")
      : null,
    module.graded || /\bunbenotet\b/i.test(module.assessment) ? null : "unbenotet",
  );
}
