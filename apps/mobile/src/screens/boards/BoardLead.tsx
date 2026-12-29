import { weekday, weekMarks, type Board, type BoardEntry, type IsoDate } from "@studium-autopilot/core";
import { StyleSheet, View } from "react-native";
import { Icon, ICON, RADIUS, SPACE, Txt, useLayout, type PageColours } from "../../ui";
import { BOARD_ICONS, daysDone, leadText, WEEKDAY_LETTERS } from "./boardText";

/** A goal of up to this many counted things shows each of them; a larger one a bar. */
const MAX_PIPS = 10;

/**
 * The page's headline on a field of its colour: the number, what is left to the goal, and how far it is. A week's days stand
 * there day by day, today ringed while it is still open, a small goal mark by mark, everything else as a bar.
 */
export function BoardLead({
  board,
  entries,
  today,
  page,
}: {
  board: Board;
  entries: readonly BoardEntry[];
  today: IsoDate;
  page: PageColours;
}) {
  const { regular } = useLayout();
  const figure = board.headline;
  if (!figure) return null;
  const { value, of, left, share, count } = leadText(board, figure, entries, today);
  const week = figure.fold === "days" && figure.over === "week" ? weekMarks(figure, entries, today) : null;
  const pips = !week && count !== null && figure.goal !== undefined && figure.goal <= MAX_PIPS && figure.goal % 1 === 0;
  const muted = { color: page.onFieldMuted };
  return (
    <View
      style={[styles.field, { backgroundColor: page.field, padding: regular ? SPACE.xl : SPACE.l }]}
      accessible
      accessibilityLabel={[figure.label, [value, of].filter(Boolean).join(" "), left, week && daysDone(week, today)]
        .filter(Boolean)
        .join(", ")}
    >
      <View style={styles.head}>
        <Txt variant="denseTitle" style={[styles.label, muted]}>
          {figure.label}
        </Txt>
        <Icon name={BOARD_ICONS[board.symbol]} size={ICON.bar} color={page.onFieldMuted} />
      </View>
      <View style={styles.numbers}>
        <Txt variant="hero" tabular style={{ color: page.onField }}>
          {value}
        </Txt>
        {of ? (
          <Txt variant="body" style={[styles.of, muted]}>
            {of}
          </Txt>
        ) : null}
        {left ? (
          <Txt variant="denseTitle" style={[styles.left, { color: page.onField }]}>
            {left}
          </Txt>
        ) : null}
      </View>
      {week ? (
        <View style={styles.week}>
          {week.map((done, day) => (
            <Mark key={day} page={page} done={done} text={WEEKDAY_LETTERS[day]!} next={weekday(today) === day + 1} />
          ))}
        </View>
      ) : pips ? (
        <View style={styles.week}>
          {Array.from({ length: figure.goal! }, (_, i) => (
            <Mark key={i} page={page} done={i < count} />
          ))}
        </View>
      ) : share !== undefined ? (
        <View style={[styles.track, { backgroundColor: page.fieldTrack }]}>
          <View style={[styles.done, { width: `${Math.round(share * 100)}%`, backgroundColor: page.onField }]} />
        </View>
      ) : null}
    </View>
  );
}

/** `next`: today, ringed while nothing is recorded for it yet. */
function Mark({ page, done, text, next }: { page: PageColours; done: boolean; text?: string; next?: boolean }) {
  return (
    <View
      style={[
        styles.mark,
        { backgroundColor: done ? page.onField : page.fieldTrack },
        next && !done ? [styles.next, { borderColor: page.onField }] : null,
      ]}
    >
      {text ? (
        <Txt variant="label" style={{ color: done ? page.field : page.onField }}>
          {text}
        </Txt>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { borderRadius: RADIUS.card, gap: SPACE.xs },
  head: { flexDirection: "row", alignItems: "flex-start", gap: SPACE.s },
  label: { flex: 1 },
  numbers: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: SPACE.s },
  of: { flexShrink: 1 },
  left: { flexGrow: 1, textAlign: "right" },
  week: { flexDirection: "row", gap: SPACE.xs, paddingTop: SPACE.xs },
  mark: { flex: 1, minHeight: 28, borderRadius: RADIUS.control, alignItems: "center", justifyContent: "center" },
  next: { borderWidth: 2 },
  track: { height: 10, borderRadius: RADIUS.pill, overflow: "hidden", marginTop: SPACE.s },
  done: { height: "100%", borderRadius: RADIUS.pill },
});
