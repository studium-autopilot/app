import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef } from "react";
import type { HostInstance, ScrollViewInstance } from "react-native";
import { focusOffset } from "./focusOffset";

/**
 * A link to the former page Anmeldungen (`RUNNING_WINDOWS`) opens Termine with the open registrations at the top of the screen:
 * the group the page gives `ref` and `onLayout`. Without one the page stays at its top. `ready`: what stands above the group has
 * its height; measured before, the group would be pushed down again under the link. `covered`: what the status bar covers of the
 * scroll view's top.
 */
export function useWindowFocus({ ready, covered }: { ready: boolean; covered: number }) {
  const { ab } = useLocalSearchParams<{ ab?: string }>();
  const scroll = useRef<ScrollViewInstance | null>(null);
  const group = useRef<HostInstance | null>(null);
  const waiting = useRef(ab === "laeuft");
  const bringIntoSight = useCallback(() => {
    const content = scroll.current?.getInnerViewRef();
    if (!waiting.current || !group.current || !content) return;
    waiting.current = false;
    group.current.measureLayout(content, (_x, y) =>
      scroll.current?.scrollTo({ y: focusOffset(y, covered), animated: true }),
    );
  }, [covered]);
  // A link while the page is open: the group is laid out already.
  useEffect(() => {
    if (ab === "laeuft") waiting.current = true;
  }, [ab]);
  useEffect(() => {
    if (!ready || !waiting.current) return;
    const frame = requestAnimationFrame(bringIntoSight);
    return () => cancelAnimationFrame(frame);
  }, [ab, ready, bringIntoSight]);
  return {
    scroll,
    place: {
      ref: (view: HostInstance | null) => {
        group.current = view;
      },
      onLayout: () => {
        if (ready) bringIntoSight();
      },
    },
  };
}
