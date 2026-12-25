import { useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Press, RegistrationBars } from "../parts";
import { Icon, ICON, mix, SPACE, Txt, useLayout, useTheme } from "../../../../ui";
import type { LookProps } from "../lookProps";
import { BoardCalendar } from "./BoardCalendar";
import { BoardTop } from "./BoardTop";
import { BoardWeek } from "./BoardWeek";
import type { WeekDay } from "./cells";
import { Ledge } from "./Ledge";
import { LaterNews, newsBelow, NothingAhead } from "./notes";
import { slateOf, type Slate } from "./slate";
import { useWeek } from "./useWeek";

/** A phone too low for the board at its full height with the next deadline under it. */
const LOW = 700;
/** What stands over and under the week's hours down to the ledge's end over the tab bar; of it the numbers' row, a registration, a change's line. */
const AROUND = { tall: 475, low: 435 } as const;
const NUMBERS = 62;
const REGISTRATION = 62;
const NEWS = 20;

/**
 * Heute as the lecture hall's board: one slate from edge to edge with what is next written large and the whole week under it, one
 * day open and the others folded, changes written where they happen. In a break the board counts the days on a calendar. On its
 * ledge lie the deadline, the exam and the day's numbers.
 */
export function WandtafelDay({ day, greeting, week }: LookProps) {
  const theme = useTheme();
  const slate = slateOf(theme);
  const { width, margin } = useLayout();
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const low = height < LOW;
  const days = useWeek(day);
  const [whole, setWhole] = useState(false);
  const { lead, moment } = day;
  const room = width - 2 * SPACE.m;
  const calendar = lead !== null && moment === "far";
  const hasWeek = lead !== null && !calendar && worthDrawing(days);
  const news = newsBelow(day.news, hasWeek ? days : []);
  const most =
    height -
    insets.top -
    (low ? AROUND.low : AROUND.tall) -
    day.registrations.length * REGISTRATION -
    news.length * NEWS;
  const unsure = days.some(({ blocks }) => blocks.some((block) => block.unsure));
  return (
    <View>
      {greeting}
      {day.age ? (
        <Txt
          variant="small"
          weight={day.age.warn ? "semibold" : "regular"}
          tone={day.age.warn ? "warn" : "muted"}
          style={styles.age}
        >
          {day.age.text}
        </Txt>
      ) : null}
      <View style={{ marginHorizontal: -margin, backgroundColor: slate.board }}>
        <RegistrationBars due={day.registrations} />
        <View style={[styles.board, low ? styles.low : null]}>
          {lead ? (
            <BoardTop
              day={day}
              lead={lead}
              slate={slate}
              width={room}
              size={low || day.registrations.length ? "low" : hasWeek ? "week" : "alone"}
            />
          ) : (
            <NothingAhead day={day} slate={slate} />
          )}
          {calendar ? <BoardCalendar day={day} slate={slate} width={room} /> : null}
          {hasWeek ? (
            <BoardWeek day={day} days={days} slate={slate} width={room} most={most} last={most + NUMBERS} />
          ) : null}
          <LaterNews news={news} all={day.changes?.open ?? (() => undefined)} slate={slate} />
          {week ? <Whole open={whole} groups={unsure} slate={slate} onPress={() => setWhole(!whole)} /> : null}
        </View>
      </View>
      <View
        style={[
          styles.rail,
          { marginHorizontal: -margin, backgroundColor: mix(theme.colors.borderStrong, slate.board, 0.75) },
        ]}
      />
      {whole && week ? <View style={styles.week}>{week}</View> : null}
      <Ledge day={day} width={width - 2 * margin} />
    </View>
  );
}

/** A week with nothing but what stands large above it (an exam after the lectures) isn't drawn. */
const worthDrawing = (days: readonly WeekDay[]) => days.reduce((sum, { blocks }) => sum + blocks.length, 0) > 1;

/** The way to the usual week, with ‹ ›, every hour and the choice of a group, in its place under the board. */
function Whole({
  open,
  groups,
  slate,
  onPress,
}: {
  open: boolean;
  groups: boolean;
  slate: Slate;
  onPress: () => void;
}) {
  const label = open ? "Stundenplan schließen" : groups ? "Stundenplan und Übungsgruppen" : "Ganzer Stundenplan";
  return (
    <Press onPress={onPress} label={label} expanded={open} reach={{ top: 14, bottom: 14 }} style={styles.whole}>
      <Txt variant="meta" weight="semibold" style={{ color: slate.ink }}>
        {label}
      </Txt>
      <Icon name={open ? "chevron.up" : "chevron.down"} size={ICON.chevron} color={slate.ink} />
    </Press>
  );
}

const styles = StyleSheet.create({
  age: { marginBottom: SPACE.s },
  board: { paddingHorizontal: SPACE.m, paddingTop: SPACE.m, paddingBottom: SPACE.m, gap: SPACE.m },
  low: { paddingTop: SPACE.s, paddingBottom: SPACE.s, gap: SPACE.s },
  rail: { height: 7 },
  week: { marginTop: SPACE.m },
  whole: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: SPACE.xs },
});
