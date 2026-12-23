import type { IsoDate } from "@studium-autopilot/core";
import { router } from "expo-router";
import { Linking, StyleSheet, useWindowDimensions, View } from "react-native";
import { openPageLink } from "../../runtime/navigation";
import { Button, DenseRow, joinParts, SPACE, typeset, useKindColour, useLayout } from "../../ui";
import { eventHref, eventTitle } from "../model/events";
import { ROW_STEP, RowLead } from "../shared/EventRow";
import type { CalendarDate } from "./calendarDates";
import { rowDay } from "./calendarModel";
import { WINDOW_LINK_LABEL, type WindowLink } from "./windowLink";
import { closesSoon, windowLine, windowStates, windowWhen } from "./windowWords";

/** Narrower for its text size (an upright iPad), the button beside the row left the title less room than "Anmeldung:" takes. */
const BESIDE_MIN = 900;

/**
 * A registration window on Termine: what for, how long it still runs or when it opens, the student's group or "angemeldet", the
 * module and where to register; while it is open and the student isn't in yet, a button that leads there (`link`). The row opens
 * the window's page, where the student ticks it off or hides it.
 */
export function WindowRow({
  date,
  today,
  group,
  settled,
  link,
  day,
  ended,
  underDay,
}: {
  date: CalendarDate & { window: NonNullable<CalendarDate["window"]> };
  today: IsoDate;
  /** The student's group of the module, if known. */
  group: string | null;
  /** The student is in or has ticked it: it asks nothing of them. */
  settled: boolean;
  link: WindowLink | null;
  /** As `EventRow`'s. */
  day?: "first" | "same";
  ended?: boolean;
  underDay?: IsoDate;
}) {
  const { regular, width } = useLayout();
  const { fontScale } = useWindowDimensions();
  const beside = regular && width / fontScale >= BESIDE_MIN;
  const colour = useKindColour()("deadline");
  const { window } = date;
  // One without an end closes on no day: its block stays empty, not its opening day among the closing days.
  const endless = window.phase === "open" && window.closes === undefined;
  const { lead, rest } = windowLine(window, today, underDay ?? (endless ? null : rowDay(date, ended)));
  const soon = !settled && closesSoon(window, today);
  const states = windowStates(window, group);
  const where = joinParts(date.moduleCode, window.place);
  const button = link ? (
    <Button
      small
      label={WINDOW_LINK_LABEL[link.kind]}
      style={beside ? styles.beside : null}
      onPress={() => (link.kind === "checklist" ? openPageLink("/pruefungen") : void Linking.openURL(link.url))}
    />
  ) : null;
  return (
    <DenseRow
      title={eventTitle(date)}
      titleLines={0}
      leading={
        <View style={regular ? styles.lead : null}>
          <RowLead
            day={day && (endless ? "same" : day)}
            date={rowDay(date, ended)}
            colour={colour}
            symbol={window.registered ? "checkmark" : "hourglass"}
            compact={!regular}
          />
        </View>
      }
      states={soon && lead ? [{ label: lead, tone: "warn" }, ...states] : states}
      // The place hyphenated here: it can hold a word wider than a phone's line at large text ("Zentrum für Medienkompetenz").
      meta={joinParts(soon ? null : lead, rest, date.moduleCode, window.place && typeset(window.place))}
      metaLines={0}
      inline
      roomy
      below={!beside && button ? <View style={styles.button}>{button}</View> : undefined}
      trailing={beside ? button : undefined}
      end={{ kind: "chevron" }}
      onPress={() => router.push(eventHref(date.id))}
      accessibilityLabel={[
        eventTitle(date),
        ...states.map((state) => state.label),
        joinParts(windowWhen(window, today), where),
      ].join(", ")}
    />
  );
}

const styles = StyleSheet.create({
  lead: { marginRight: ROW_STEP },
  button: { marginTop: 4, alignItems: "flex-start" },
  beside: { alignSelf: "center", marginLeft: SPACE.s },
});
