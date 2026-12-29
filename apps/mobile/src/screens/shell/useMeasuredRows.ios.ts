import { onGeometryChange } from "@expo/ui/swift-ui/modifiers";
import { useEffect, useRef, useState } from "react";
import { withReports, type DrawnHeights } from "./drawnHeights";
import { measuredRows } from "./menuHeight";

/** A part of the ≡ list, in its order: a page's href, a module's code, "label" or "divider"; a row or not. */
export interface ListPart {
  id: string;
  row: boolean;
}

/** The modifiers that report a part's height. */
export type MeasureModifiers = ReturnType<typeof onGeometryChange>[];

/** The ≡ list's rows as drawn, for one layout and its parts (see `useMeasuredRows`). */
export type MeasuredRows = ReturnType<typeof useMeasuredRows>;

/** The key of a row's label, beside the parts' ids (hrefs, module codes, "divider:…", "row:…"). */
const text = (id: string) => `text:${id}`;

/**
 * The ≡ list's rows as drawn, kept by the component that outlives the list (`NavControls`): the iPad's panel mounts anew each
 * time it opens, and with the heights kept inside it every open started on the estimate and could step by a row as it grew
 * (review, 20.11.); now every open after the first starts on the rows as drawn. Called with the list's `layout` (its width and
 * text size), `parts`, and the row `lineOf` whose label is one line at every text size: `measure(id)` gives the modifiers that
 * report a part's height (SwiftUI's `onGeometryChange`), `measureText(id)` those for a row's label, and `rows` the rows
 * (`measuredRows`), null until every part in `parts` has reported. `line` is that one-line label as drawn (null until reported),
 * a line of text, where the list's foot is cut (`shownHeight`): from a row's height alone a line can't be told at the usual
 * sizes, where a row of one line is a tap high, nor how many lines a row holds below them. In another layout all is measured
 * again. The parts' reports of a frame come in as one: unfolding the modules for the first time drew twelve new parts, and a render
 * of the list for each, while the panel began to grow on the JS thread, stalled its first frames (simulator, 14.12.).
 */
export function useMeasuredRows() {
  const [drawn, setDrawn] = useState<DrawnHeights>({ layout: "", heights: {} });
  // This frame's reports, taken in at its end; a report in another layout drops those of the one before.
  const batch = useRef<{ layout: string; reports: Record<string, number>; frame: number } | null>(null);
  useEffect(
    () => () => {
      if (batch.current) cancelAnimationFrame(batch.current.frame);
    },
    [],
  );
  return (layout: string, parts: readonly ListPart[], lineOf: string) => {
    const heights = drawn.layout === layout ? drawn.heights : {};
    const report = (id: string, height: number) => {
      const was = batch.current;
      if (was?.layout === layout) {
        was.reports[id] = height;
        return;
      }
      if (was) cancelAnimationFrame(was.frame);
      const frame = requestAnimationFrame(() => {
        const taken = batch.current;
        batch.current = null;
        if (taken) setDrawn((known) => withReports(known, taken.layout, taken.reports));
      });
      batch.current = { layout, reports: { [id]: height }, frame };
    };
    const measure = (id: string): MeasureModifiers => [onGeometryChange(({ height }) => report(id, height))];
    const line = heights[text(lineOf)] ?? null;
    const rows = measuredRows(
      parts.map(({ id, row }) => ({ height: heights[id], row, text: row ? heights[text(id)] : undefined })),
      line,
    );
    return { rows, line, measure, measureText: (id: string) => measure(text(id)) };
  };
}
