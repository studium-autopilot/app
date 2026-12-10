import type { ModuleFacts, Term } from "@studium-autopilot/core";
import { assessment, ects, joinParts } from "../../ui/format";

const TERMS: Readonly<Record<Term, string>> = { winter: "WS", summer: "SS" };
const LANGUAGES: Readonly<Record<"de" | "en", string>> = { de: "Deutsch", en: "Englisch" };

/**
 * The handbook's chips that tell this module apart: "6 ECTS · 1. FS · Klausur 90 Min." (+ "unbenotet"), the language only when
 * it isn't German alone, the terms it is offered in only when it doesn't run this semester (review 13.11.: "WS" beside the
 * semester's own name said nothing). "unbenotet" once on the page: not where the handbook's form already is that word (SQ100,
 * E381), which stands here or, with `form` false, in the header.
 */
export function factLine(module: ModuleFacts, running: boolean, form: boolean): string {
  return joinParts(
    ects(module.ects),
    module.recommendedSemester > 0 ? `${module.recommendedSemester}. FS` : null,
    !running && module.offered.length ? module.offered.map((term) => TERMS[term]).join(" und ") : null,
    form ? assessment(module.assessment) : null,
    module.languages.length && module.languages.join() !== "de" ? module.languages.map((language) => LANGUAGES[language]).join(" und ") : null,
    module.graded || /\bunbenotet\b/i.test(module.assessment) ? null : "unbenotet",
  );
}
