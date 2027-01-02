import { useEffect, useRef, useState } from "react";
import { useAnimatedStyle, useSharedValue } from "react-native-reanimated";
import { landingSpots } from "../../../../runtime/landing";
import { holdBack } from "../../../../runtime/startGate";
import { useHeute } from "../model/useHeute";
import type { Words } from "../pages/Waiting";
import { clear, pauses, weekSaid } from "./ending";

/** How long the finished week stands before it is Heute's, in ms. */
const STANDS = 1900;
/** The longest Heute takes to stand. */
const MADE = 2600;
const FADE = 380;

/** Where no road is drawn the student's week stands there once more, with what it holds over it, and then the page fades into Heute. */
export function useFade(input: { on: boolean; still: boolean; signed: boolean; onLanded: () => void }) {
  const { on } = input;
  const heute = useHeute();
  const [said, setSaid] = useState<Words | null>(null);
  const [pace] = useState(pauses);
  const page = useSharedValue(1);
  const latest = useRef({ ...input, heute });
  useEffect(() => {
    latest.current = { ...input, heute };
  });
  useEffect(() => {
    if (!on) return;
    let live = true;
    const play = async () => {
      const { signed, still } = latest.current;
      const { timetable } = latest.current.heute;
      setSaid(weekSaid(latest.current.heute, signed, timetable.sessions.length > 0));
      const until = Date.now() + (still ? 0 : STANDS);
      // The words come first: Heute is made in one go, which holds the page up.
      await pace.wait(still ? 0 : 400);
      holdBack([]);
      await landingSpots(["greeting"], MADE);
      await pace.wait(until - Date.now());
      if (!live) return;
      clear(page, 0, FADE);
      setTimeout(() => live && latest.current.onLanded(), FADE + 40);
    };
    void play();
    return () => void (live = false);
    // Once: it plays from its first moment to its end, whatever Heute's data does under it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on]);
  /** The week the words count: the student's own, with what the sign-in brought. */
  const week = said ? heute.timetable : null;
  return { said, week, skip: pace.skip, page: useAnimatedStyle(() => ({ opacity: page.value })) };
}
