import { weekGrid, withShortCodes, type Timetable } from "@studium-autopilot/core";
import { useMemo } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { shallowEqual, useSnapshotSelector } from "../../../../state/store";
import { Card, SPACE, textScale, Txt, WeekGridView } from "../../../../ui";
import { hourAtSize } from "../../../../ui/charts/pure";
import { moduleShort } from "../../../model/modules";
import { useNow } from "../../../model/useNow";
import { openWeek, startWeek } from "../model/startWeek";
import type { Own } from "../model/useOwn";
import { overBar, SIDE } from "../parts/place";
import { Show } from "../parts/Show";
import type { Frame } from "../world/shots";
import { roadBegins } from "../world/weeks";

/** The week's own title and days over its hours, and the card's padding, in points. */
const HEAD = 62;
/** The line over it while it is only possible. */
const MAYBE = 26;
const WIDEST = 1100;

/**
 * The student's week as it is published, where no road is drawn: the same answer to "is that me?" as the phones' road gives. For a
 * programme whose hours aren't published, what the plan has in this semester.
 */
export function OwnWeek({
  own,
  finished,
  frame,
  still,
  foot,
}: {
  own: Own | null;
  /** The student's own week, once the app has it: it stands here before it is Heute's. */
  finished: Timetable | null;
  frame: Frame;
  still: boolean;
  foot: number;
}) {
  const { published, calendar } = useSnapshotSelector(
    (s) => ({ published: s.published, calendar: s.study.calendar }),
    shallowEqual,
  );
  const { today, now } = useNow();
  const { fontScale } = useWindowDimensions();
  const grid = useMemo(() => {
    if (!own) return null;
    const source = { published, calendar, catalog: own.catalog, today };
    const timetable =
      finished ?? (own.open && own.unsaid ? openWeek(source, own.profile).timetable : startWeek(source, own.profile));
    return withShortCodes(
      weekGrid(timetable, calendar, roadBegins(calendar, today), { date: today, minute: 0 }),
      own.catalog,
    );
  }, [own, finished, published, calendar, today]);
  if (!own || !grid) return null;
  const top = foot + SPACE.l;
  const room = frame.height - overBar(frame) - top - HEAD - SPACE.m - (own.open && own.unsaid ? MAYBE : 0);
  const hours = (grid.endMinute - grid.startMinute) / 60;
  const usual = hourAtSize(38, textScale("small", fontScale));
  return (
    <Show key={`${own.catalog.id} ${own.semester} ${own.track}`} on still={still} style={[styles.page, { top }]}>
      {own.open && own.unsaid && !grid.empty ? (
        <Txt variant="meta" tone="muted" style={styles.maybe}>
          Was davon deins ist, hängt von der Variante ab.
        </Txt>
      ) : null}
      <Card>
        {grid.empty ? (
          <View style={styles.modules}>
            <Txt variant="metric">Dein Semester</Txt>
            <Txt variant="body" tone="muted">
              {own.modules.length > 0
                ? own.modules.map((module) => module.name).join(", ")
                : "Was du darin hast, kommt mit der Variante oder mit deinem Uni-Login."}
            </Txt>
          </View>
        ) : (
          <WeekGridView
            grid={grid}
            today={today}
            minute={now.minute}
            nameOf={(item) => (item.moduleCode ? moduleShort(own.catalog, item.moduleCode) : item.title)}
            // As high as the window leaves it, and no higher than on Heute.
            hourHeight={Math.min(usual, Math.max(18, room / hours))}
            names
          />
        )}
      </Card>
    </Show>
  );
}

const styles = StyleSheet.create({
  page: { position: "absolute", left: SIDE - SPACE.s, right: SIDE - SPACE.s, maxWidth: WIDEST, pointerEvents: "none" },
  modules: { gap: SPACE.s },
  maybe: { paddingHorizontal: SPACE.s, paddingBottom: SPACE.s },
});
