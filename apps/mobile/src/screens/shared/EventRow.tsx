import type { SFSymbol } from "expo-symbols";
import type { IsoDate, StudyEvent } from "@studium-autopilot/core";
import { router } from "expo-router";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import {
  DateBlock,
  type DateKind,
  DenseRow,
  eventKindOf,
  grownWidth,
  Icon,
  ICON,
  joinParts,
  keepParts,
  Row,
  useKindColour,
  useTheme,
} from "../../ui";
import { rowDay, whenBesideDay, whenUnderDay } from "../dates/calendarModel";
import { eventHref, eventPills, eventTitle, eventWhen } from "../model/events";

/** An exam period's clipboard holds several exams where an exam is one pencil; a lecture-free entry is a pause, as the university names its breaks. */
const KIND_SYMBOL: Readonly<Record<DateKind, SFSymbol>> = {
  deadline: "hourglass",
  exam: "pencil.line",
  uni: "building.columns",
  event: "person.2",
  examPeriod: "pencil.and.list.clipboard",
  lectureFree: "pause",
};

export interface EventRowProps {
  event: StudyEvent;
  today: IsoDate;
  done?: boolean;
  /**
   * A phone's row (`DenseRow`, about 48 pt): a smaller kind symbol, the title a size below and in full, and the states as
   * coloured words in front of the meta line ("geschätzt · freiwillig · Do 12.11. · 18:00"); a done deadline says "erledigt".
   * The full row gave each pill a line of its own.
   */
  compact?: boolean;
  /**
   * A list grouped by day, as Obsidian's agenda with its big day numbers (review o1, gap 25): "first" leads with the day's date
   * block, tinted in the kind of the row beside it as Heute's blocks are (review o2: grey here, tinted there), "same" keeps its
   * place empty, so a day's rows hang under its date; the meta then leaves the date to the block.
   */
  day?: "first" | "same";
  /** A list by the day each date ends ("Vergangen", "Läuft"): the block shows a period's last day (`rowDay`). */
  ended?: boolean;
  /**
   * The day the list's head names (Termine's selected day): no block, and the meta leaves the head's words to it
   * (`whenUnderDay`).
   */
  underDay?: IsoDate;
}

/** Any event as a row: kind symbol in its colour, title, pills, when · module; in a list by day, the day's date block first. */
export function EventRow({ event, today, done, compact, day, ended, underDay }: EventRowProps) {
  const kindColour = useKindColour();
  const kind = eventKindOf(event);
  const colour = kindColour(kind);
  const symbol = done ? "checkmark" : KIND_SYMBOL[kind];
  const meta = joinParts(eventWhen(event, today), event.moduleCode);
  const when = underDay ? whenUnderDay(event, underDay, today) : day ? whenBesideDay(event, today, ended) : null;
  const shownMeta = when === null ? meta : joinParts(when, event.moduleCode);
  const open = () => router.push(eventHref(event.id));
  // VoiceOver hears the date the block or the head shows.
  const label =
    when !== null ? [eventTitle(event), ...eventPills(event).map((pill) => pill.label), meta].join(", ") : undefined;
  const leading = (
    <RowLead day={day} date={rowDay(event, ended)} colour={colour} symbol={symbol} compact={Boolean(compact)} />
  );
  if (compact) {
    const states = [...(done ? [{ label: "erledigt", tone: "good" as const }] : []), ...eventPills(event)];
    return (
      <DenseRow
        title={eventTitle(event)}
        titleLines={0}
        leading={leading}
        states={states}
        meta={keepParts(shownMeta)}
        metaLines={0}
        onPress={open}
        {...(label ? { accessibilityLabel: label } : {})}
      />
    );
  }
  // On a wide page the meta line sits on the right, so most events take one line, as in Obsidian's agenda.
  if (when !== null)
    return (
      <Row
        title={eventTitle(event)}
        strike={done}
        leading={leading}
        pills={eventPills(event)}
        meta={shownMeta}
        inline
        end={{ kind: "chevron" }}
        onPress={open}
        {...(label ? { accessibilityLabel: label } : {})}
      />
    );
  return (
    <Row
      title={eventTitle(event)}
      strike={done}
      symbol={{ name: symbol, color: colour }}
      pills={eventPills(event)}
      meta={meta}
      inline
      end={{ kind: "chevron" }}
      onPress={open}
    />
  );
}

/** A date block's width at the default text size (`DateBlock`: at least 52 pt). */
const DAY_WIDTH = 52;
/** The kind symbol's disc, on a phone and on a wide page. */
export const KIND_DISC = { compact: 26, regular: 30 };

/** A wide page's `Row` sets its text 4 pt further from what leads it than `DenseRow`: added there, the titles of one list line up. */
export const ROW_STEP = 4;

/** What leads a row of Termine: in a list by day the day's block (`first`) or its empty place (`same`), then the kind's symbol. */
export function RowLead({
  day,
  date,
  colour,
  symbol,
  compact,
}: {
  day: "first" | "same" | undefined;
  date: IsoDate;
  colour: string;
  symbol: SFSymbol;
  compact: boolean;
}) {
  const theme = useTheme();
  const { fontScale } = useWindowDimensions();
  const size = compact ? KIND_DISC.compact : KIND_DISC.regular;
  // The round kind symbols stay (the review counted them the app's best iconography).
  const round = (
    <View
      style={[
        styles.symbol,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: theme.tint(colour, "soft", theme.colors.card),
        },
      ]}
      accessible={false}
    >
      <Icon name={symbol} size={ICON.symbol} color={colour} />
    </View>
  );
  if (!day) return round;
  return (
    <View style={styles.lead}>
      {/* The day's column keeps one width, so a day's rows line up under its block; it grows with the text as the block does. */}
      <View style={{ width: grownWidth(DAY_WIDTH, fontScale) }} accessible={false}>
        {day === "first" ? <DateBlock date={date} color={colour} /> : null}
      </View>
      {round}
    </View>
  );
}

const styles = StyleSheet.create({
  symbol: { alignItems: "center", justifyContent: "center" },
  lead: { flexDirection: "row", alignItems: "center", gap: 8 },
});
