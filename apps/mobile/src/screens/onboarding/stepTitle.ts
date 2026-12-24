import type { PartRole } from "@studium-autopilot/core";
import type { OnboardingStep } from "./onboardingSteps";

/** Each step asks one question, in the student's words; "Deine Angaben" names the answers, so no name stands twice. */
const TITLE: Readonly<Record<OnboardingStep, string | null>> = {
  welcome: null,
  programme: "Was studierst du?",
  part: "Welches Nebenfach?",
  start: "Studienbeginn",
  po: "Welche Prüfungsordnung?",
  track: "Welche Variante?",
  about: "Über dich",
  interests: "Was interessiert dich?",
  storage: "Wo sollen deine Unterlagen liegen?",
  login: "Mit der Uni verbinden",
};

/** The part step after a Lehramt subject, which asks for the second one. */
const SUBJECT_TITLE = "Welches zweite Fach?";

/** A step's title, the part step's by the slot's role. */
export function stepTitle(step: OnboardingStep, part?: PartRole): string | null {
  return step === "part" && part === "subject" ? SUBJECT_TITLE : TITLE[step];
}
