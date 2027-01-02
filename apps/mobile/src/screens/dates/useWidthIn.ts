import { useCallback, useLayoutEffect, useRef, useState, type ComponentRef } from "react";
import type { LayoutChangeEvent, View } from "react-native";

/**
 * A view's width in one of its layouts, 0 until it was measured there. A width kept from the layout before draws the first picture
 * wrong: the semester opened as narrow as the month beside its day, with the next semester in sight. `onLayout` comes after that
 * picture, so a new layout is measured before it is painted; `onLayout` tells what changes later, as when the window does.
 */
export function useWidthIn(layout: string) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const [measured, setMeasured] = useState({ layout, width: 0 });
  const take = useCallback(
    (width: number) =>
      // The web's `onLayout` rounds to whole points, which is no other width.
      setMeasured((was) => (was.layout === layout && Math.abs(was.width - width) < 1 ? was : { layout, width })),
    [layout],
  );
  useLayoutEffect(() => {
    const width = ref.current?.getBoundingClientRect().width ?? 0;
    if (width > 0) take(width);
  }, [take]);
  return {
    ref,
    onLayout: (e: LayoutChangeEvent) => take(e.nativeEvent.layout.width),
    width: measured.layout === layout ? measured.width : 0,
  };
}
