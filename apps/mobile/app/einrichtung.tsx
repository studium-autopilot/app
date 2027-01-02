import { OnboardingScreen } from "../src/screens/onboarding/OnboardingScreen";
import { useNewStart } from "../src/screens/onboarding/start/StartStage";

/** The new first start stands over the navigator (`StartStage`), and its page under it is empty. */
export default function FirstStartPage() {
  return useNewStart() ? null : <OnboardingScreen />;
}
