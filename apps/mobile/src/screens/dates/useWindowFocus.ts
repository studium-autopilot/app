import { useLocalSearchParams } from "expo-router";
import { useEffect, useRef } from "react";
import type { HostInstance, ScrollViewInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { rowTop, useLayout } from "../../ui";

/**
 * A link to the former page Anmeldungen (`RUNNING_WINDOWS`) opens Termine with the open registrations at the top of the screen:
 * the group the page gives `ref` and `onLayout`. Without one the page stays at its top.
 */
export function useWindowFocus() {
  const { ab } = useLocalSearchParams<{ ab?: string }>();
  const { top: insetTop } = useSafeAreaInsets();
  const top = useRef(0);
  top.current = rowTop(insetTop, useLayout().regular);
  const scroll = useRef<ScrollViewInstance | null>(null);
  const group = useRef<HostInstance | null>(null);
  const waiting = useRef(ab === "laeuft");
  const bringIntoSight = () => {
    const content = scroll.current?.getInnerViewRef();
    if (!waiting.current || !group.current || !content) return;
    waiting.current = false;
    group.current.measureLayout(content, (_x, y) =>
      scroll.current?.scrollTo({ y: Math.max(0, y - top.current), animated: true }),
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
