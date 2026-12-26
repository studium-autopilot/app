import {
  addDays,
  planWeek,
  semesterOfDate,
  type CourseKind,
  type GridItem,
  type IsoDate,
  type WeekGrid,
} from "@studium-autopilot/core";
import { useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { DateBlock, SPACE, Txt, useLayout, useTheme, WeekGridView } from "../../ui";
import { useNow } from "../model/useNow";
import { Line, StageCard } from "./StageCards";

/** Days' names over the grid and the room its hours leave above and below. */
const GRID_HEAD = 40;
/** An hour on a wide iPad, and the most it is ever drawn: higher, the app's own week doesn't read well. */
const HOUR = 58;
const HOUR_MOST = 72;
/** The least height the week needs with an hour at its lowest, and what each of the two cards under it takes with its gap; a wide iPad's have two lines. */
const LEAST = { week: 212, card: 84 } as const;
const UPRIGHT_LEAST = { week: 256, card: 84 } as const;
const WIDE_LEAST = { week: 300, card: 140 } as const;
/** The line that calls them examples, with its gap. */
const CAPTION = 30;
/** Up to this text size a phone's columns hold the example's names. */
const WEEK_SCALE = 1.15;

type Example = readonly [column: number, from: number, name: string, colour: number, kind: CourseKind, room: string];

/** A first year in the sciences; short names, so none breaks in a phone's column. Invented. */
export const MORNING: readonly Example[] = [
  [0, 8, "Biologie", 1, "lecture", "HS 21"],
  [0, 12, "Chemie", 2, "lecture", "HS 9"],
  [1, 10, "Physik", 3, "lecture", "HS 25"],
  [2, 8, "Chemie", 2, "exercise", "Raum 4"],
  [2, 12, "Statistik", 5, "lecture", "HS 23"],
  [3, 10, "Biologie", 1, "exercise", "Raum 12"],
];
/** What an iPad's taller week also shows. */
const AFTERNOON: readonly Example[] = [
  [1, 14, "Statistik", 5, "tutorial", "Raum 7"],
  [3, 14, "Physik", 3, "exercise", "Raum 3"],
];

export function exampleWeek(today: IsoDate, items: readonly Example[], end: number): WeekGrid {
  const { monday } = planWeek(today);
  const days = [0, 1, 2, 3, 4].map((n) => addDays(monday, n));
  return {
    monday,
    isoWeek: 1,
    weeksFromToday: 0,
    semester: semesterOfDate(today),
    days,
    startMinute: 8 * 60,
    endMinute: end * 60,
    hasOnline: false,
    empty: null,
    items: items.map(([column, from, title, colour, kind, room], i): GridItem => ({
      seriesId: `example-${i}`,
      moduleCode: `example-${title}`,
      kind,
      title,
      room,
      date: days[column] ?? monday,
      column,
      startMinute: from * 60 + 15,
      endMinute: from * 60 + 105,
      blockStart: from * 60,
      blockEnd: from * 60 + 120,
      online: false,
      status: "normal",
      today: days[column] === today,
      now: false,
      cancelReason: null,
      exception: false,
      colour,
      placeholder: false,
      lane: 0,
      lanes: 1,
      aside: false,
      leaveRoom: false,
    })),
  };
}

/** The welcome: the app's own week, deadlines and new documents, all of it an example and marked as one. */
export function ExampleCards() {
  const { categories, colors } = useTheme();
  const { wide, regular } = useLayout();
  // On a small phone the words need the room: what doesn't fit whole stays away, the week first.
  const [stage, setStage] = useState(0);
  const { fontScale } = useWindowDimensions();
  const least = wide ? WIDE_LEAST : regular ? UPRIGHT_LEAST : LEAST;
  const week = stage >= least.week && fontScale <= WEEK_SCALE;
  const under = Math.floor((stage - (week ? least.week : 0)) / (least.card * Math.max(1, fontScale)));
  const { today } = useNow();
  // The week takes what the two cards under it leave of the stage.
  const [room, setRoom] = useState(0);
  const end = regular ? 16 : 14;
  const hourHeight = Math.min(HOUR_MOST, Math.max(20, (room - GRID_HEAD) / (end - 8)));
  const due = (days: number, title: string, meta: string) => (
    <View style={styles.line}>
      <DateBlock date={addDays(today, days)} color={categories.deadline} />
      <View style={styles.grow}>
        <Txt variant="denseTitle">{title}</Txt>
        <Txt variant="small" tone="muted">
          {meta}
        </Txt>
      </View>
    </View>
  );
  return (
    // Measured round the line too: by the room under it, the line would take the room it needs to show, and flicker.
    <View
      style={styles.example}
      onLayout={(e) => setStage(e.nativeEvent.layout.height - CAPTION * Math.max(1, fontScale))}
    >
      {stage >= least.card ? (
        <Txt variant="meta" style={{ color: colors.onStageMuted }}>
          So sieht es aus, hier mit Beispielen
        </Txt>
      ) : null}
      <View style={[styles.example, wide ? styles.middle : null]}>
        {week ? (
          <StageCard
            label="Woche"
            style={[styles.grow, wide ? { maxHeight: HOUR * (end - 8) + GRID_HEAD + 52 } : null]}
          >
            <View
              accessible
              accessibilityRole="image"
              accessibilityLabel="Beispiel: ein Stundenplan"
              style={styles.week}
              onLayout={(e) => setRoom(e.nativeEvent.layout.height)}
            >
              {room ? (
                <WeekGridView
                  grid={exampleWeek(today, regular ? [...MORNING, ...AFTERNOON] : MORNING, end)}
                  today={today}
                  nameOf={(item) => item.title}
                  hourHeight={hourHeight}
                  roomGrowth={1}
                  names
                />
              ) : null}
            </View>
          </StageCard>
        ) : null}
        {under >= 1 ? (
          <StageCard label="Nächste Frist">
            {due(3, "Abgabe Übungsblatt 4", "Statistik, in 3 Tagen")}
            {wide ? due(8, "Anmeldung zum Praktikum", "Chemie, in 8 Tagen") : null}
          </StageCard>
        ) : null}
        {under >= 2 ? (
          <StageCard label="Neu in ILIAS">
            <Line symbol="doc.text" title="Vorlesung 5.pdf" meta="Biologie" />
            {wide ? <Line symbol="doc.text" title="Übungsblatt 5.pdf" meta="Statistik" /> : null}
          </StageCard>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  example: { flex: 1, gap: SPACE.m },
  middle: { justifyContent: "center" },
  grow: { flex: 1, minWidth: 0 },
  week: { flex: 1, minHeight: 0, overflow: "hidden" },
  line: { flexDirection: "row", alignItems: "center", gap: SPACE.s },
});
