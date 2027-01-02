import { useReduceMotion } from "../../../ui";
import { useScreenReader } from "../../onboarding/useScreenReader";

/**
 * Whether the picture holds still: with Reduce Motion, and while a screen reader is on. Android reports a moving layer to TalkBack
 * as a changed page ten times a second, and who listens doesn't see it move.
 */
export function useStill(): boolean {
  const reduce = useReduceMotion();
  const reader = useScreenReader();
  return reduce || reader === true;
}
