import { useHeldBack } from "../../src/runtime/startGate";
import { TodayScreen } from "../../src/screens/today/TodayScreen";

/** Heute, which a first start that still stands over it holds back until nothing moves any more. */
export default function Today() {
  return useHeldBack("heute") ? null : <TodayScreen />;
}
