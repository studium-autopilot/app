import type { PartRole } from "@studium-autopilot/core";
import type { OnboardingStep } from "./onboardingSteps";

/** Each step asks one question, in the student's words; "Deine Angaben" names the answers, so no name stands twice. */
const TITLE: Readonly<Record<OnboardingStep, string | null>> = {
  welcome: null,
  programme: "Was studierst du?",
  part: "Welches Nebenfach?",
  start: "Wann hast du angefangen?",
  po: "Welche Prüfungsordnung?",
  track: "Welche Variante?",
  about: "Über dich",
  interests: "Was interessiert dich?",
  storage: "Wo sollen deine Unterlagen liegen?",
  login: "Mit der Uni verbinden",
};

/** The storage step in the Windows app, which has one place and so no question: it says where the documents go. */
const DESKTOP_STORAGE_TITLE = "Hier landen deine Unterlagen";

/** The part step after a Lehramt subject, which asks for the second one. */
const SUBJECT_TITLE = "Welches zweite Fach?";

/** A step's title, in the Windows app (`desktop`) its own for the storage step, the part step's by the slot's role. */
export function stepTitle(step: OnboardingStep, desktop: boolean, part?: PartRole): string | null {
  if (step === "part" && part === "subject") return SUBJECT_TITLE;
  return step === "storage" && desktop ? DESKTOP_STORAGE_TITLE : TITLE[step];
}
