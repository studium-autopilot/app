import { addDays, isoWeek, quietWeek, weekAgenda, type EmptyWeek, type IsoDate } from "@studium-autopilot/core";
import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { shallowEqual, useSnapshotSelector } from "../../state/store";
import { Button, count, dateRange, FitRows, joinParts, SPACE, Txt, useLayout, useTheme } from "../../ui";
import { CompactAgendaRow } from "./CompactAgendaRow";
import { planElsewhere } from "../model/planElsewhere";
import { useMissingData } from "../today/useDataState";
import { quietWeekText, repeatsHeading } from "./quietWeekText";

/** The rows shown before "n weitere Einträge", as many as the lists under the week show. */
const ROWS_SHOWN = 6;

export interface QuietWeekProps {
  monday: IsoDate;
  empty: EmptyWeek;
  today: IsoDate;
  /** Shows another week in the card (the next one with sessions). */
  onShowWeek?: (monday: IsoDate) => void;
}

/**
 * The week card's body for a week without sessions, in place of the grid. A lecture-free week said "vorlesungsfrei" in a card as
 * tall as a full week, over the deadlines it held (Philip, 18.11.: "Improve pls"). It says what the week is and what the calendar
 * knows about it (`quietWeekText`), then every deadline, exam, event and registration window of the week, in the lists' rows
 * (`weekAgenda`; not the break's own entry, which the heading names: `repeatsHeading`), or that it holds none (or, before the
 * first data, that it doesn't know: `missingData`); and leads to the next week of the timetable with sessions, where there is
 * one, as a quiet button (‹ › reach it too). The card is as tall as that; what the timetable doesn't have (the next semester
 * before Alma has it) it doesn't promise.
 */
export function QuietWeek({ monday, empty, today, onShowWeek }: QuietWeekProps) {
  const { timetable, study } = useSnapshotSelector((s) => ({ timetable: s.timetable, study: s.study }), shallowEqual);
  const { colors } = useTheme();
  const { pad } = useLayout();
  const missing = useMissingData();
  const elsewhere = useMemo(() => planElsewhere(study.catalog), [study.catalog]);
  // Whether a week has sessions doesn't depend on the hour: worked out once a day.
  const quiet = useMemo(
    () => quietWeek(timetable, study.calendar, monday, { date: today, minute: 0 }),
    [timetable, study.calendar, monday, today],
  );
  const rows = useMemo(
    () => weekAgenda(study, today, monday).filter((row) => !(row.kind === "event" && repeatsHeading(row.event, empty))),
    [study, today, monday, empty],
  );
  // A break is the calendar's word; a week without sessions is one only once the timetable was loaded, and never where it is kept elsewhere.
  const noSessions = empty.kind === "noSessions";
  const text =
    noSessions && elsewhere.timetable
      ? { title: `Stundenplan in ${elsewhere.timetable.name}`, meta: "" }
      : noSessions && missing.timetable
        ? { title: "Stundenplan noch nicht geladen", meta: "" }
        : quietWeekText(empty, quiet, today, elsewhere.partner !== undefined);
  const next = quiet.nextTeachingWeek;
  const leads = next !== null && onShowWeek !== undefined;
  const [expanded, setExpanded] = useState(false);
  const items = rows.map((row, index) => ({
    key: `${row.kind}-${row.date}-${index}`,
    node: <CompactAgendaRow row={row} today={today} />,
  }));
  return (
    <View style={styles.wrap}>
      <View style={styles.what}>
        <Txt variant="area">{text.title}</Txt>
        {text.meta ? (
          <Txt variant="meta" tone="muted">
            {text.meta}
          </Txt>
        ) : null}
      </View>
      {rows.length ? (
        // The rows reach the card's edges, as a list in a card does; last in it, its bottom too.
        <View
          style={[
            styles.rows,
            { marginHorizontal: -pad, marginBottom: leads ? 0 : -pad, borderTopColor: colors.border },
          ]}
        >
          <FitRows
            rows={items}
            expanded={expanded}
            onExpand={setExpanded}
            moreLabel={(n) => count(n, "weiterer Eintrag", "weitere Einträge")}
            limit={ROWS_SHOWN}
          />
        </View>
      ) : (
        // In the meta line's size: it closes what the line above says, it doesn't outweigh it.
        <Txt variant="meta" tone="muted">
          {missing.dates
            ? "Fristen, Prüfungen und Termine sind noch nicht geladen."
            : "Keine Fristen, Prüfungen oder Termine in dieser Woche."}
        </Txt>
      )}
      {next !== null && leads ? (
        <View style={styles.next}>
          {/* The quiet button's own padding pulled back, so its words start where the lines above do. */}
          <Button
            label="Zur nächsten Vorlesungswoche"
            variant="quiet"
            small
            flush="leading"
            onPress={() => onShowWeek?.(next)}
          />
          <Txt variant="small" tone="muted" tabular>
            {joinParts(`KW ${isoWeek(next).week}`, dateRange(next, addDays(next, 4), today))}
          </Txt>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: SPACE.l },
  what: { gap: SPACE.xs },
  rows: { borderTopWidth: StyleSheet.hairlineWidth },
  next: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: SPACE.m },
});
