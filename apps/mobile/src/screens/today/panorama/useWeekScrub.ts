import { useEffect, useRef } from "react";
import { Platform } from "react-native";
import * as Haptics from "expo-haptics";
import { useScrub } from "../../../ui/charts";

/** How long a week stays after the finger lifted, before the boat drifts back to today: long enough to read it and tap a date. */
const STAY = 4000;

/** What a key does to a slider: a week on, a week back, or nothing. */
export const stepOf = (key: string): number =>
  key === "ArrowRight" || key === "ArrowUp" ? 1 : key === "ArrowLeft" || key === "ArrowDown" ? -1 : 0;

/**
 * The week a finger on the river is at, out of `count`; `step` moves it for a screen reader, from `here`, and `keys` for the
 * Windows app's keyboard, which reaches it like any slider.
 */
export function useWeekScrub(count: number, here: number) {
  const { index, pick, handlers } = useScrub(count);
  const back = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hold = () => {
    if (back.current) clearTimeout(back.current);
  };
  const stay = () => {
    hold();
    back.current = setTimeout(() => pick(null), STAY);
  };
  useEffect(() => hold, []);
  // Each week the boat passes is felt, as a picker's rows are.
  const felt = useRef<number | null>(null);
  useEffect(() => {
    if (index !== null && index !== felt.current) void Haptics.selectionAsync();
    felt.current = index;
  }, [index]);
  const step = (by: number) => {
    pick(Math.max(0, Math.min(count - 1, (index ?? here) + by)));
    stay();
  };
  const onKeyDown = (event: { key: string; preventDefault(): void }) => {
    const by = stepOf(event.key);
    if (by === 0) return;
    // The page would scroll under it.
    event.preventDefault();
    step(by);
  };
  const keys: object = Platform.OS === "web" ? { tabIndex: 0, onKeyDown } : {};
  return { index, handlers, hold, stay, step, keys };
}
