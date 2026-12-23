import { dueSoon, upcomingEvents, type IsoDate } from "@studium-autopilot/core";
import { useEffect, useMemo, useRef, useState, type MutableRefObject, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { shallowEqual, useSnapshotSelector } from "../../state/store";
import {
  Card,
  count,
  EmptyState,
  FitRows,
  heldHeight,
  releasedHeight,
  RowGroup,
  Segmented,
  SPACE,
  useHeldHeight,
  useLayout,
} from "../../ui";
import { agendaEvent } from "../model/events";
import { CompactAgendaRow } from "../shared/CompactAgendaRow";
import { TodoList } from "./TodoList";
import { useMissingData } from "./useDataState";

type Tab = "deadlines" | "events" | "todos";

/** The lists' windows, the same on every device, so the counts in the control agree. */
const DEADLINE_DAYS = 60;
const EVENT_DAYS = 28;
/** Under the week, the rows shown before "n weitere …". */
const DEADLINES_SHOWN = 6;
const EVENTS_SHOWN = 8;

export interface TodayAgendaProps {
  today: IsoDate;
  /**
   * One card next to the week (iPad landscape), as tall as the week less `endInset`, the same height on every tab: the rows that
   * fit from its top and one naming the rest, which opens the whole list in place. Its column must take the week's height (the
   * card lies over it until opened, so it never makes the row taller).
   */
  panel?: boolean;
  /**
   * Under the lists: the notices, on an iPhone where the studies stand (not the panel's: beside the week the notices stand at the
   * column's foot, `listsFoot`). What the lists hold beyond their rows stays under it, at the page's end.
   */
  footer?: ReactNode;
  /** Where the panel's card ends, short of its column's end: over the notices and above ≡ (`listsFoot`). */
  endInset?: number;
  /** The panel opens or closes its whole list (`Screen.endInside`: closed, the page keeps no room of its own for ≡). */
  onExpanded?: (expanded: boolean) => void;
  /** Under the week: the page calls it as it scrolls (`Screen.onScroll`), and the held lists let go once out of sight. */
  release?: MutableRefObject<((below: number) => void) | null>;
}

/**
 * Fristen (60 days) · Termine (4 weeks) · To-dos, behind one segmented control, in dense rows (`CompactAgendaRow`: about 48 pt,
 * the pills as words in the meta line). The same windows and counts on every device (review s1: "Fristen 12" beside the week,
 * "Fristen 6" under it, for the same data): under the week the nearest 6 deadlines or 8 events, as the panel next to the week
 * (iPad landscape) what fits beside it, never scrolling on its own (Philip, 11.11.: two columns that scrolled on their own
 * disturbed him); either way "4 weitere Fristen" opens the rest in place, and the page scrolls as one. Switching tabs
 * never moves the control on the screen: the lists keep the tallest height they have had (`useHeldHeight`), so a shorter list
 * can't shorten the page and make it scroll, and an opened panel stays open for the next tab.
 */
export function TodayAgenda({ today, panel = false, footer, endInset = 0, release, onExpanded }: TodayAgendaProps) {
  const { study, todos } = useSnapshotSelector((s) => ({ study: s.study, todos: s.todos }), shallowEqual);
  const { pad } = useLayout();
  const missing = useMissingData();
  const [tab, setTab] = useState<Tab>("deadlines");
  const [expanded, setExpanded] = useState(false);
  useEffect(() => onExpanded?.(expanded), [expanded, onExpanded]);
  // The panel's place down to its end and its control's height: the rows get what they leave.
  const [area, setArea] = useState(0);
  const [head, setHead] = useState(0);
  const listRoom = panel && !expanded && area > 0 ? Math.max(0, area - head - 2 * StyleSheet.hairlineWidth) : undefined;
  const hold = useHeldHeight();
  // Under the week the lists hold their tallest height (a shorter tab must not shorten the page under the finger), and let go
  // once the extra lies below the screen: no empty band stays at the page's end (Philip's photo, 12.11.).
  const [held, setHeld] = useState(0);
  const natural = useRef(0);
  const heldNow = useRef(0);
  heldNow.current = held;
  useEffect(() => {
    if (!release || panel) return;
    release.current = (below) => {
      const next = releasedHeight(heldNow.current, natural.current, below);
      if (next !== heldNow.current) setHeld(next);
    };
    return () => {
      release.current = null;
    };
  }, [release, panel]);
  const due = useMemo(() => dueSoon(study, today, DEADLINE_DAYS), [study, today]);
  const events = useMemo(() => upcomingEvents(study, today, EVENT_DAYS), [study, today]);
  const openTodos = todos.filter((t) => !t.done).length;
  const control = (
    <Segmented<Tab>
      value={tab}
      onChange={setTab}
      options={[
        { key: "deadlines", label: "Fristen", count: due.length },
        { key: "events", label: "Termine", count: events.length },
        { key: "todos", label: "To-dos", count: openTodos },
      ]}
    />
  );
  const empty = (text: string) =>
    panel ? (
      <View style={{ paddingHorizontal: pad }}>
        <EmptyState text={text} />
      </View>
    ) : (
      <EmptyState text={text} />
    );
  const rows = (
    items: readonly { key: string; node: ReactNode }[],
    more: (hidden: number) => string,
    limit: number,
    end: readonly string[],
  ) =>
    panel ? (
      <FitRows
        rows={items}
        expanded={expanded}
        onExpand={setExpanded}
        moreLabel={more}
        height={listRoom}
        endNote={end}
      />
    ) : (
      <RowGroup>
        <FitRows rows={items} expanded={expanded} onExpand={setExpanded} moreLabel={more} limit={limit} />
      </RowGroup>
    );
  const dueRows = due.map((row) => {
    const key = `${row.kind}-${agendaEvent(row).id}`;
    return { key, node: <CompactAgendaRow key={key} row={row} today={today} /> };
  });
  const eventRows = events.map((row) => {
    const key = row.kind === "event" ? row.event.id : row.date;
    return { key, node: <CompactAgendaRow key={key} row={row} today={today} /> };
  });
  const list =
    tab === "deadlines" ? (
      due.length ? (
        rows(dueRows, (n) => count(n, "weitere Frist", "weitere Fristen"), DEADLINES_SHOWN, [
          "Keine weiteren Fristen in den nächsten 60 Tagen",
          "Keine weiteren Fristen",
        ])
      ) : (
        empty(
          missing.dates
            ? "Fristen sind noch nicht geladen."
            : `Keine Fristen in den nächsten 60 Tagen.${missing.login ? "" : " Abgaben aus ILIAS kommen mit dem Uni-Login."}`,
        )
      )
    ) : tab === "events" ? (
      events.length ? (
        rows(eventRows, (n) => count(n, "weiterer Termin", "weitere Termine"), EVENTS_SHOWN, [
          "Keine weiteren Termine in den nächsten vier Wochen",
          "Keine weiteren Termine",
        ])
      ) : (
        empty(missing.dates ? "Termine sind noch nicht geladen." : "Keine Termine in den nächsten vier Wochen.")
      )
    ) : (
      <TodoList
        todos={todos}
        today={today}
        fit={panel ? { expanded, onExpand: setExpanded, height: listRoom } : undefined}
      />
    );

  if (!panel) {
    // Opened, the lists may shrink again: "Weniger anzeigen" must not leave the opened height empty under them.
    return (
      <View style={expanded ? null : { minHeight: held }}>
        <View
          style={styles.stack}
          onLayout={(e) => {
            const height = e.nativeEvent.layout.height;
            natural.current = height;
            if (!expanded) setHeld((old) => heldHeight(old, height));
          }}
        >
          {control}
          {list}
          {footer}
        </View>
      </View>
    );
  }
  // Closed, the card lies over its column down to `endInset`, one height for the three tabs: the rows from its top, then the
  // line that says how the list goes on, and what is left of the card under it. As tall as what it showed, it ended 200 pt
  // higher on Termine than on Fristen, and what stood under it moved with the tab (review 17.11.). Opened, it takes its place
  // in the page, which then scrolls, and grows to the row's foot where the week beside it ends lower.
  return (
    <View
      style={expanded ? [hold.style, styles.grow] : [StyleSheet.absoluteFill, { bottom: endInset }]}
      onLayout={expanded ? hold.onLayout : (e) => setArea(e.nativeEvent.layout.height)}
    >
      <Card flush style={expanded ? styles.grow : styles.fill}>
        <View style={{ padding: pad }} onLayout={(e) => setHead(e.nativeEvent.layout.height)}>
          {control}
        </View>
        {list}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: SPACE.m },
  fill: { flex: 1 },
  // Grows past its content, never below it (`flex: 1` would let the content's height go, and the row's with it).
  grow: { flexGrow: 1 },
});
