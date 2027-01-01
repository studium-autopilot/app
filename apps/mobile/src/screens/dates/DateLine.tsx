import { daysBetween, type IsoDate } from "@studium-autopilot/core";
import { router } from "expo-router";
import { Linking, Pressable, StyleSheet, View } from "react-native";
import { openPageLink } from "../../runtime/navigation";
import {
  Button,
  eventKindOf,
  Icon,
  ICON,
  isPhaseKind,
  joinParts,
  LINE_GAP,
  partRuns,
  PRESSED_OPACITY,
  RADIUS,
  SPACE,
  TONE_TEXT,
  Txt,
  useKindColour,
  useTheme,
} from "../../ui";
import { eventHref, eventPills, eventTitle, eventWhen } from "../model/events";
import { KIND_SYMBOL } from "../shared/kindSymbol";
import type { CalendarDate } from "./calendarDates";
import { clockOn, countdown, lasting, moduleWord } from "./dateFacts";
import type { Calendar } from "./useCalendar";
import { rowLink, WINDOW_LINK_LABEL } from "./windowLink";
import { closesSoon, windowLine, windowStates, windowWhen } from "./windowWords";

/**
 * A date in the agenda or among a day's deadlines: its kind's symbol, its name, what matters about it, and at the end the clock
 * time. An open registration shows how much of its time is gone and leads to where one registers. The row opens the date's page.
 */
export function DateLine({
  date,
  day,
  calendar,
  counted = true,
}: {
  date: CalendarDate;
  /** The day it stands under; null for a window without an end. */
  day: IsoDate | null;
  calendar: Calendar;
  /** Says how many days are left; a day's own head does already. */
  counted?: boolean;
}) {
  const { colors } = useTheme();
  const kindColour = useKindColour();
  const { study, today } = calendar;
  const kind = eventKindOf(date);
  const done = calendar.done(date);
  const { window } = date;
  const settled = calendar.settled(date);
  const link = window && !settled ? rowLink(date, window, calendar.checklist) : null;
  const line = window ? windowLine(window, today, day) : null;
  const soon = window ? !settled && closesSoon(window, today) : false;
  const states = [
    ...(done ? [{ label: "erledigt", tone: "good" as const }] : []),
    ...(soon && line?.lead ? [{ label: line.lead, tone: "warn" as const }] : []),
    ...(window ? windowStates(window, calendar.groupOf(date)) : eventPills(date)),
  ];
  const module = moduleWord(date, study.catalog);
  const share =
    window?.phase === "open" && !settled && window.from && window.closes && window.closes > window.from
      ? daysBetween(window.from, today) / daysBetween(window.from, window.closes)
      : null;
  const facts = line
    ? joinParts(
        soon || (!counted && window?.phase !== "open") ? null : line.lead,
        share === null ? line.rest : sinceLeftOut(line.rest),
        module,
        window?.place,
      )
    : joinParts(
        counted && day ? countdown(day, today) : null,
        day ? lasting(date, day, today) : null,
        module,
        isPhaseKind(kind) ? null : date.place,
      );
  const runs = partRuns([...states.map((state) => state.label), facts]);
  const clock = !line && day ? clockOn(date, day) : null;
  const quiet = done || (settled && Boolean(window));
  const colour = quiet ? colors.good : kindColour(kind);
  return (
    <View style={styles.line}>
      <Pressable
        onPress={() => router.push(eventHref(date.id))}
        accessibilityRole="button"
        accessibilityLabel={[
          eventTitle(date),
          // The dates behind it say how long it still runs.
          ...states.map((state) => state.label).filter((label) => label !== line?.lead),
          window
            ? joinParts(windowWhen(window, today), module, window.place)
            : joinParts(eventWhen(date, today), module),
        ].join(", ")}
        style={({ pressed }) => [styles.row, pressed ? { opacity: PRESSED_OPACITY } : null]}
      >
        <View style={styles.symbol}>
          <Icon name={quiet ? "checkmark" : KIND_SYMBOL[kind]} size={ICON.symbol} color={colour} weight="medium" />
        </View>
        <View style={styles.words}>
          <Txt variant="denseTitle" tone={quiet ? "muted" : "text"} strike={done}>
            {eventTitle(date)}
          </Txt>
          {states.length || facts ? (
            <Txt variant="meta" tone="muted">
              {states.map((state, i) => (
                <Txt key={state.label} variant="meta" tone={TONE_TEXT[state.tone]} weight="semibold">
                  {runs[i]}
                </Txt>
              ))}
              {runs[states.length]}
            </Txt>
          ) : null}
          {share !== null ? (
            <View style={[styles.track, { backgroundColor: colors.track }]}>
              <View
                style={[
                  styles.gone,
                  {
                    width: `${Math.round(share * 100)}%`,
                    backgroundColor: soon ? colors.warnBar : colors.borderStrong,
                  },
                ]}
              />
            </View>
          ) : null}
        </View>
        {clock ? (
          <Txt variant="denseTitle" tabular tone={quiet ? "muted" : kind === "deadline" ? "warn" : "text"}>
            {clock}
          </Txt>
        ) : null}
      </Pressable>
      {link ? (
        <Button
          small
          variant="quiet"
          icon="arrow.up.forward.app"
          label={WINDOW_LINK_LABEL[link.kind]}
          style={styles.link}
          onPress={() => (link.kind === "checklist" ? openPageLink("/pruefungen") : void Linking.openURL(link.url))}
        />
      ) : null}
    </View>
  );
}

/** Its bar shows since when a window runs: "bis 23:59 · seit Mo 09.11." without the last part. */
const sinceLeftOut = (rest: string) => joinParts(...rest.split(/\s·\s/).filter((part) => !part.startsWith("seit ")));

const SYMBOL = 20;

const styles = StyleSheet.create({
  line: { paddingVertical: SPACE.s },
  row: { flexDirection: "row", gap: SPACE.s },
  symbol: { width: SYMBOL, height: 19, alignItems: "center", justifyContent: "center" },
  words: { flex: 1, minWidth: 0, gap: LINE_GAP },
  track: { height: 4, borderRadius: RADIUS.pill, overflow: "hidden", marginTop: SPACE.xs },
  gone: { height: 4, borderRadius: RADIUS.pill },
  link: { marginLeft: SYMBOL },
});
