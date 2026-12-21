import { useRef, useState } from "react";
import type { GestureResponderEvent, LayoutChangeEvent, ViewProps } from "react-native";
import { scrubCell, scrubStep, type ScrubEvent, type ScrubState } from "./scrub";

export interface Scrub {
  /** The picked cell (`column * rows + row`), or null while nothing is picked. */
  index: number | null;
  /** Spread on the chart's touch area: a tap picks the cell under the finger, a drag along the chart moves the pick. */
  handlers: Pick<
    ViewProps,
    | "onLayout"
    | "onStartShouldSetResponder"
    | "onResponderGrant"
    | "onResponderMove"
    | "onResponderRelease"
    | "onResponderTerminationRequest"
    | "onResponderTerminate"
  >;
  /** Picks a cell from outside (back to the default after a change of data). */
  pick(index: number | null): void;
}

/**
 * Picking one of `columns` × `rows` equal cells of a chart by touch, the app's stand-in for a tooltip: the chart shows the picked
 * cell's values in its readout line. Cells are 6–20 pt wide, too narrow for one button each, so the whole chart is one touch area
 * and the finger's position picks: on lifting a tap, or along a sideways drag. A drag up or down scrolls the page and picks
 * nothing (`scrubStep`).
 * The marks inside the touch area need `pointerEvents="none"`: `locationX` is relative to the view the finger is on.
 */
export function useScrub(columns: number, initial: number | null = null, rows = 1): Scrub {
  const [state, setState] = useState<ScrubState>({ index: initial, before: initial, touch: null });
  const size = useRef({ width: 0, height: 0 });
  const step = (event: ScrubEvent) => setState((current) => scrubStep(current, event));
  const at = (kind: "down" | "move") => (event: GestureResponderEvent) => {
    const cell = scrubCell(event.nativeEvent.locationX, event.nativeEvent.locationY, size.current, columns, rows);
    if (cell !== null) step({ kind, cell, x: event.nativeEvent.locationX, y: event.nativeEvent.locationY });
  };
  const index = state.index;
  return {
    index: index !== null && index < columns * rows ? index : null,
    pick: (picked) => step({ kind: "pick", index: picked }),
    handlers: {
      onLayout: (event: LayoutChangeEvent) => {
        size.current = { width: event.nativeEvent.layout.width, height: event.nativeEvent.layout.height };
      },
      onStartShouldSetResponder: () => true,
      onResponderGrant: at("down"),
      onResponderMove: at("move"),
      onResponderRelease: () => step({ kind: "up" }),
      onResponderTerminationRequest: () => true,
      onResponderTerminate: () => step({ kind: "scrolled" }),
    },
  };
}
