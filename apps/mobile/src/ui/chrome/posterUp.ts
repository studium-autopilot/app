import { useNavigationState, useRoute } from "expo-router/react-navigation";
import { useEffect, useSyncExternalStore } from "react";

/** How many posters fill the page in front: the system's bar and the band behind it, both drawn far above the page, follow. */
let up = 0;
const listeners = new Set<() => void>();
const change = (by: 1 | -1) => {
  up += by;
  listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** While `shown`, a poster fills this page, and the page is the front one of its stack: under a sheet, which leaves its top in sight, too. */
export function useShowsPoster(shown: boolean): void {
  const { key } = useRoute();
  const front = useNavigationState((state) => state.routes[state.index]?.key === key);
  const seen = shown && front;
  useEffect(() => {
    if (!seen) return;
    change(1);
    return () => change(-1);
  }, [seen]);
}

export const usePosterUp = (): boolean =>
  useSyncExternalStore(
    subscribe,
    () => up > 0,
    () => false,
  );
