import { useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import type { HostInstance, ScrollViewInstance } from "react-native";
import type { ExamRowPlace } from "./ExamRow";
import { SPACE } from "../../ui/theme";

/**
 * Which exam rows of Prüfungen are open, and the one to bring into sight: the exam a link named (`examPath`: Heute, Termine, a
 * module, a notification) or a pin or checklist row of the page tapped. That row opens and the page scrolls to put it at the top,
 * once it is laid out; every other row opens and closes with a tap of its own.
 */
export function useExamFocus() {
  const { pruefung } = useLocalSearchParams<{ pruefung?: string }>();
  const scroll = useRef<ScrollViewInstance | null>(null);
  const views = useRef(new Map<string, HostInstance>());
  const target = useRef<string | null>(pruefung ?? null);
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set(pruefung ? [pruefung] : []));

  const bringIntoSight = (id: string) => {
    const view = views.current.get(id);
    const page = scroll.current;
    const content = page?.getInnerViewRef();
    if (target.current !== id || !view || !page || !content) return;
    target.current = null;
    view.measureLayout(content, (_x, y) => page.scrollTo({ y: Math.max(0, y - SPACE.l), animated: true }));
  };
  const show = (id: string) => {
    target.current = id;
    setOpen((was) => (was.has(id) ? was : new Set(was).add(id)));
    // An open row doesn't lay out again: it is measured on the next frame.
    requestAnimationFrame(() => bringIntoSight(id));
  };
  // A link while the page is open (iOS keeps one Prüfungen, `openPage`) names a new exam.
  useEffect(() => {
    if (pruefung) show(pruefung);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new link moves the page
  }, [pruefung]);

  const toggle = (id: string) =>
    setOpen((was) => {
      const next = new Set(was);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const place: ExamRowPlace = {
    ref: (id, view) => {
      if (view) views.current.set(id, view);
      else views.current.delete(id);
    },
    laidOut: bringIntoSight,
  };
  return { scroll, isOpen: (id: string) => open.has(id), toggle, show, place };
}
