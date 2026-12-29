import type { IsoDate } from "@studium-autopilot/core";
import { CANTEENS, canteenOf, type Canteen, type Meal, type MealDay } from "@studium-autopilot/uni";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { type MensaPlanState, type MensaPrefs, useActions, useSnapshotSelector } from "../../../state/store";
import {
  Button,
  EmptyState,
  Icon,
  ICON,
  joinParts,
  MenuButton,
  PRESSED_OPACITY,
  RADIUS,
  RowGroup,
  Screen,
  SPACE,
  TAP,
  Txt,
  useLayout,
  useTheme,
} from "../../../ui";
import { useNow } from "../../model/useNow";
import { openCampusLink } from "../ContactActions";
import { CanteenCard } from "./CanteenCard";
import { closureAhead, openDays, openingToday, servingOver, type OpeningToday } from "./canteenHours";
import { DayStrip } from "./DayStrip";
import { MealRow } from "./MealRow";
import { filters, filterText, misfits } from "./mensaFilter";
import { MensaFilterSheet } from "./MensaFilterSheet";
import { dayTitle, dayToShow, mensaStatus, shownDays } from "./mensaText";

const CANTEEN_OPTIONS = CANTEENS.map((canteen) => ({ key: canteen.id, label: canteen.name }));
/** The meta line's height: the canteen's menu keeps its 44 pt to tap but takes only that in the head. */
const META_LINE = 18;

/**
 * Mensa: the plan of the canteen picked last, from the Studierendenwerk's own feed, with everything its page shows. The days stand
 * in a strip (`DayStrip`); the page opens on the next one the student can still eat at. A day is a menu card (`MealRow`): its
 * meals, then what goes with them, then what the student's filter leaves out, with the reason. Closures come from the overview of
 * opening hours, which the plan doesn't know. In a wide window the canteen's card stands beside the day, else under it. The plan
 * loads when the page opens (every 30 minutes, each new day, on a pull); a failed fetch keeps the last plan and the line beside
 * the canteen says why.
 */
export function MensaScreen() {
  const mensa = useSnapshotSelector((s) => s.mensa);
  const actions = useActions();
  const { today, now } = useNow();
  const { wide, gap } = useLayout();
  const [chosen, setChosen] = useState<IsoDate | null>(null);
  const [filtering, setFiltering] = useState(false);
  const canteen = canteenOf(mensa.canteen) ?? CANTEENS[0]!;
  const plan = mensa.plans[canteen.id];
  const opening = mensa.openings[canteen.id];
  const loading = mensa.loading.has(canteen.id);
  // When the page comes into view, and on a new day: a page left open overnight shows the new day's plan in the morning.
  // The focus effect loads on the way in (and on a switch of canteen); the day's effect only when the day turns, so opening the
  // page asks once, not twice.
  useFocusEffect(useCallback(() => void actions.mensa.loadMensa(canteen.id), [actions, canteen.id]));
  const loadedOn = useRef(today);
  useEffect(() => {
    if (loadedOn.current === today) return;
    loadedOn.current = today;
    void actions.mensa.loadMensa(canteen.id);
  }, [actions, canteen.id, today]);
  const days = shownDays(openDays(canteen, plan?.days ?? [], opening), today);
  const day = dayToShow(days, today, servingOver(canteen, now), chosen);
  const hours = openingToday(canteen, now, opening);
  const setPrefs = (prefs: Partial<MensaPrefs>) => void actions.mensa.setPrefs(prefs);
  const main = day ? (
    <View style={styles.day}>
      <View>
        <Txt variant="area">{dayTitle(day.date, today)}</Txt>
        <PrefsLine prefs={mensa.prefs} onPress={() => setFiltering(true)} />
      </View>
      <DayCard key={`${canteen.id}-${day.date}`} day={day} prefs={mensa.prefs} onReset={setPrefs} />
    </View>
  ) : (
    <NoPlan
      plan={plan}
      loading={loading}
      canteen={canteen}
      onRetry={() => void actions.mensa.loadMensa(canteen.id, true)}
    />
  );
  const card = <CanteenCard canteen={canteen} opening={opening} skipped={plan?.skipped ?? 0} today={today} />;
  return (
    <Screen
      head={{
        title: "Mensa",
        actions: [
          {
            icon: filters(mensa.prefs) ? "line.3.horizontal.decrease.circle.fill" : "line.3.horizontal.decrease.circle",
            label: "Filter und Preise",
            onPress: () => setFiltering(true),
          },
        ],
        below: (
          <CanteenHead
            canteen={canteen}
            hours={hours}
            ahead={closureAhead(opening, today)}
            status={mensaStatus(plan, loading, today)}
            onChoose={(id) => void actions.mensa.chooseCanteen(id)}
          />
        ),
      }}
      onRefresh={() => actions.mensa.loadMensa(canteen.id, true)}
    >
      {day ? <DayStrip days={days} value={day.date} today={today} onChange={setChosen} /> : null}
      {day && days[0]?.date !== today && !hours.closedToday ? <Txt tone="muted">Heute kein Speiseplan.</Txt> : null}
      {wide ? (
        <View style={[styles.columns, { gap }]}>
          <View style={styles.main}>{main}</View>
          <View style={styles.aside}>{card}</View>
        </View>
      ) : (
        <>
          {main}
          {card}
        </>
      )}
      <MensaFilterSheet
        visible={filtering}
        prefs={mensa.prefs}
        onChange={setPrefs}
        onClose={() => setFiltering(false)}
      />
    </Screen>
  );
}

/** Which canteen, whether it is open now, a closure to come, and how fresh the plan is. */
function CanteenHead({
  canteen,
  hours,
  ahead,
  status,
  onChoose,
}: {
  canteen: Canteen;
  hours: OpeningToday;
  ahead: string | null;
  status: { text: string; warn: boolean };
  onChoose: (id: Canteen["id"]) => void;
}) {
  const { colors } = useTheme();
  const open = hours.state === "now";
  const shut = hours.closedToday;
  return (
    <View style={styles.head}>
      <View style={styles.headLine}>
        <MenuButton label="Mensa" value={canteen.id} options={CANTEEN_OPTIONS} onChange={onChoose} />
        <Txt variant="meta" tone={status.warn ? "warn" : "muted"} tabular style={styles.status}>
          {status.text}
        </Txt>
      </View>
      {hours.text ? (
        <View style={styles.hours}>
          <View style={[styles.dot, { backgroundColor: open ? colors.good : shut ? colors.warn : colors.faint }]} />
          {/* Green only while it is open: "Geöffnet 11:30–14:00" in a colour read as open now in the morning too (review o3). */}
          <Txt
            variant="meta"
            tone={open ? "good" : shut ? "warn" : "muted"}
            weight={open || shut ? "semibold" : undefined}
            tabular
            style={styles.hoursText}
          >
            {hours.text}
          </Txt>
        </View>
      ) : null}
      {ahead ? (
        <Txt variant="meta" tone="warn" weight="semibold" tabular>
          {ahead}
        </Txt>
      ) : null}
    </View>
  );
}

/** Whose prices the day shows and what the filter leaves out; opens the sheet that changes both. */
function PrefsLine({ prefs, onPress }: { prefs: MensaPrefs; onPress: () => void }) {
  const { colors } = useTheme();
  const text = joinParts(
    prefs.price === "guest" ? "Preise für Beschäftigte und Gäste" : "Preise für Studierende",
    filterText(prefs),
  );
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${text}, ändern`}
      hitSlop={SPACE.s}
      style={({ pressed }) => [styles.prefs, pressed ? { opacity: PRESSED_OPACITY } : null]}
    >
      <Txt variant="meta" tone="accentText" style={styles.prefsText}>
        {text}
      </Txt>
      <Icon name="chevron.right" size={ICON.inline} color={colors.accentText} weight="semibold" />
    </Pressable>
  );
}

/** One day: the meals, what goes with them, and last what the filter leaves out. */
function DayCard({
  day,
  prefs,
  onReset,
}: {
  day: MealDay;
  prefs: MensaPrefs;
  onReset: (prefs: Partial<MensaPrefs>) => void;
}) {
  const fits = (meal: Meal) => misfits(meal, prefs).length === 0;
  const mains = day.meals.filter((meal) => !meal.side && fits(meal));
  const sides = day.meals.filter((meal) => meal.side && fits(meal));
  const others = day.meals.filter((meal) => !fits(meal));
  const rows = (meals: readonly Meal[]) =>
    meals.map((meal, index) => <MealRow key={index} meal={meal} prefs={prefs} />);
  const hidden = others.some((meal) => !meal.side);
  return (
    <>
      {mains.length ? <RowGroup>{rows(mains)}</RowGroup> : null}
      {!mains.length ? (
        <View style={styles.none}>
          <Txt tone="muted">{hidden ? "Kein Gericht passt zu deinem Filter." : "Nur Beilagen und Desserts."}</Txt>
          {hidden ? (
            <Button label="Filter zurücksetzen" onPress={() => onReset({ diet: "all", without: [] })} small />
          ) : null}
        </View>
      ) : null}
      {sides.length ? <RowGroup label="Beilagen, Salat und Dessert">{rows(sides)}</RowGroup> : null}
      {others.length ? <RowGroup label="Passt nicht zu deinem Filter">{rows(others)}</RowGroup> : null}
    </>
  );
}

/** No day to show: why, and the next step. Before the first fetch while it loads, nothing (the line beside the canteen says it). */
function NoPlan({
  plan,
  loading,
  canteen,
  onRetry,
}: {
  plan: MensaPlanState | undefined;
  loading: boolean;
  canteen: Canteen;
  onRetry: () => void;
}) {
  if (!plan) return null;
  if (plan.fetchedAt === null) {
    if (loading) return null;
    return plan.problem === "unrecognised" ? (
      <EmptyState
        text="Den Speiseplan konnte die App nicht lesen."
        action={{ label: "Beim Studierendenwerk ansehen", onPress: () => openCampusLink(canteen.page) }}
      />
    ) : (
      <EmptyState
        text="Den Speiseplan konnte die App nicht laden."
        action={{ label: "Aktualisieren", onPress: onRetry }}
      />
    );
  }
  return (
    <EmptyState
      text="Kein Speiseplan für die nächsten Tage."
      action={{ label: "Beim Studierendenwerk ansehen", onPress: () => openCampusLink(canteen.page) }}
    />
  );
}

const DOT = 8;

const styles = StyleSheet.create({
  head: { gap: SPACE.xs },
  // The menu's 44 pt reach into the gaps above and below, so the head keeps every page's rhythm (it stood 12 pt lower, review o2).
  headLine: { flexDirection: "row", alignItems: "center", gap: SPACE.m, marginVertical: -(TAP - META_LINE) / 2 },
  status: { flex: 1, textAlign: "right" },
  hours: { flexDirection: "row", alignItems: "center", gap: SPACE.s },
  hoursText: { flex: 1 },
  dot: { width: DOT, height: DOT, borderRadius: RADIUS.pill },
  columns: { flexDirection: "row", alignItems: "flex-start" },
  main: { flex: 2, minWidth: 0 },
  aside: { flex: 1, minWidth: 0 },
  day: { gap: SPACE.m },
  prefs: { flexDirection: "row", alignItems: "center", gap: SPACE.xs, alignSelf: "flex-start" },
  prefsText: { flexShrink: 1 },
  none: { gap: SPACE.s, alignItems: "flex-start" },
});
