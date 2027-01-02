import { lazy, Suspense, useLayoutEffect, useState } from "react";
import { raiseArrival } from "../../../runtime/arrival";
import { holdSplash } from "../../../runtime/splashHold";
import { useArrivalHeld } from "../../../runtime/startGate";
import { shallowEqual, useSnapshotSelector } from "../../../state/store";

/** Loaded when it is needed: whoever is set up must not wait at every start for what moves only in the first one. */
const StandingStart = lazy(() => import("./StandingStart"));

/**
 * The first start over the whole app. It stands over the navigator, not in a page of it: one drawing lives through the switch from
 * the first start to Heute, and comes down on it.
 */
export function StartStage() {
  const { ready, onboarded } = useSnapshotSelector((s) => ({ ready: s.ready, onboarded: s.onboarded }), shallowEqual);
  const confirming = useArrivalHeld();
  const asks = ready && (!onboarded || confirming);
  const [stands, setStands] = useState(false);
  if (asks && !stands) {
    // Until the first start is loaded and its mark lies under the splash's: without it there would be frames of an empty page.
    holdSplash();
    setStands(true);
  }
  useLayoutEffect(() => {
    // Data from another device sets the student up without them: then there is no arrival, only Heute.
    if (stands && !asks && !raiseArrival()) setStands(false);
  }, [stands, asks]);
  return stands ? (
    <Suspense fallback={null}>
      <StandingStart onLanded={() => setStands(false)} />
    </Suspense>
  ) : null;
}
