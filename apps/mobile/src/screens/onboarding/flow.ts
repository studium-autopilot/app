import type { ReactNode } from "react";
import type { Animated, StyleProp, ViewStyle } from "react-native";
import type { OnboardingDraft } from "./OnboardingSummary";
import type { OnboardingStep } from "./onboardingSteps";

/** The first start as `OnboardingFrame` draws it: where the student is, what they answered, and the step's parts to place. */
export interface Flow {
  step: OnboardingStep;
  /** "3 von 7"; null on the welcome. */
  count: { index: number; count: number } | null;
  /** No programme picked yet: what the profile names is a default, not an answer. */
  unanswered: boolean;
  /** The study start is an answer, or on screen: the plan marks today's semester. */
  started: boolean;
  /** The degree has one Gesamtnote to aim at. */
  withGrade: boolean;
  /** The answers came from Obsidian: the welcome shows their plan instead of the examples. */
  fromObsidian: boolean;
  draft: OnboardingDraft;
  /** The step's question; null on the welcome. */
  title: string | null;
  body: ReactNode;
  action: ReactNode;
  /** "Deine Angaben", each row the way back to its step; null where nothing is answered yet. */
  summary: ReactNode;
  /** The way back; null on the welcome. */
  onBack: (() => void) | null;
  /** The step's entrance (`useStepMotion`). */
  motion: Animated.WithAnimatedValue<StyleProp<ViewStyle>>;
}
