import { useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import type { HostInstance, ScrollViewInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { ExamRowPlace } from "./ExamRow";
import { followRow, toggled, withOpen, type RowTarget } from "./examRowTap";
import { rowTop, useLayout } from "../../ui";

/**
 * Which exam rows of Prüfungen are open, and the one to bring into sight: the exam a link named (`examPath`: Heute, Termine, a
 * module, a notification) or a pin or checklist row of the page tapped. That row opens and the page scrolls to put it at the top,
 * once it is laid out, and keeps it there while the page above it still settles (`settled`); every other row opens and closes
 * with a tap of its own. `pinned`: the page's head stays and the rows scroll below it (`Screen`).
 */
export function useExamFocus(pinned: boolean) {
  const { pruefung } = useLocalSearchParams<{ pruefung?: string }>();
  const { top: insetTop } = useSafeAreaInsets();
  const top = rowTop(insetTop, useLayout().regular, pinned);
  const scroll = useRef<ScrollViewInstance | null>(null);
  const views = useRef(new Map<string, HostInstance>());
  const target = useRef<RowTarget | null>(pruefung ? { id: pruefung, until: null } : null);
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set(pruefung ? [pruefung] : []));

  const bringIntoSight = (id: string) => {
    const view = views.current.get(id);
    const page = scroll.current;
    const content = page?.getInnerViewRef();
    if (!view || !page || !content) return;
    const follow = followRow(target.current, id, performance.now());
    if (!follow) return;
    target.current = follow;
    view.measureLayout(content, (_x, y) => page.scrollTo({ y: Math.max(0, y - top), animated: true }));
  };
  const show = (id: string) => {
    target.current = { id, until: null };
    setOpen((was) => withOpen(was, id));
    // An open row doesn't lay out again: it is measured on the next frame.
    requestAnimationFrame(() => bringIntoSight(id));
  };
  // A link that reaches the open page names a new exam.
  useEffect(() => {
    if (pruefung) show(pruefung);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new link moves the page
  }, [pruefung]);

  /** The student moves the page or opens a row: from here on it stays where they put it. */
  const release = () => {
    target.current = null;
  };
  const settled = () => {
    if (target.current) bringIntoSight(target.current.id);
  };
  const toggle = (id: string) => {
    release();
    setOpen((was) => toggled(was, id));
  };
  const place: ExamRowPlace = {
    ref: (id, view) => {
      if (view) views.current.set(id, view);
      else views.current.delete(id);
    },
    laidOut: bringIntoSight,
  };
  const page = { scrollRef: scroll, onScrollBeginDrag: release, onContentSizeChange: settled };
  return { page, isOpen: (id: string) => open.has(id), toggle, show, place };
}
