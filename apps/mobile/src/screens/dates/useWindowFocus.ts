import { useLocalSearchParams } from "expo-router";
import { useEffect, useRef } from "react";
import type { HostInstance, ScrollViewInstance } from "react-native";
import { SPACE } from "../../ui/tokens";

/**
 * A link to the former page Anmeldungen (`RUNNING_WINDOWS`) opens Termine with the open registrations at the top of the screen:
 * the group the page gives `ref` and `onLayout`. Without one the page stays at its top.
 */
export function useWindowFocus() {
  const { ab } = useLocalSearchParams<{ ab?: string }>();
  const scroll = useRef<ScrollViewInstance | null>(null);
  const group = useRef<HostInstance | null>(null);
  const waiting = useRef(ab === "laeuft");
  const bringIntoSight = () => {
    const content = scroll.current?.getInnerViewRef();
    if (!waiting.current || !group.current || !content) return;
    waiting.current = false;
    group.current.measureLayout(content, (_x, y) =>
      scroll.current?.scrollTo({ y: Math.max(0, y - SPACE.l), animated: true }),
    );
  };
  // A link while the page is open: the group is laid out already.
  useEffect(() => {
    if (ab !== "laeuft") return;
    waiting.current = true;
    const frame = requestAnimationFrame(bringIntoSight);
    return () => cancelAnimationFrame(frame);
  }, [ab]);
  return {
    scroll,
    place: {
      ref: (view: HostInstance | null) => {
        group.current = view;
      },
      onLayout: bringIntoSight,
    },
  };
}
