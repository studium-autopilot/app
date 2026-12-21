import { CANTEENS, canteenOf, type Canteen, type MealDay } from "@studium-autopilot/uni";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Linking, Platform, StyleSheet, View } from "react-native";
import { type MensaPlanState, useActions, useSnapshotSelector } from "../../state/store";
import {
  count,
  DenseRow,
  EmptyState,
  euro,
  Footnote,
  fullDate,
  joinParts,
  keepParts,
  MenuButton,
  RowGroup,
  Screen,
  SPACE,
  TAP,
  tileColumns,
  TileGrid,
  Txt,
  useLayout,
  wholeWords,
} from "../../ui";
import { useNow } from "../model/useNow";
import { openDays, openingToday, servingOver, weeklyOpening } from "./canteenHours";
import { openCampusLink } from "./ContactCard";
import { caption } from "./contactText";
import { openAddress } from "./contactText";
import {
  aboutInRow,
  allergenText,
  dayLabel,
  foldedDayLabel,
  lineLabel,
  mealStates,
  mensaStatus,
  shownDays,
  sideText,
} from "./mensaText";

const CANTEEN_OPTIONS = CANTEENS.map((canteen) => ({ key: canteen.id, label: canteen.name }));
/** A dish's words move to the next line whole up to this length ("Kartoffelsa-/lat", "Beilagenbuf-/fet", review o2). */
const WHOLE_WORD = 18;
/** The meta line's height: the canteen's menu keeps its 44 pt to tap but takes only that in the head. */
const META_LINE = 18;

/**
 * Mensa (feature list no. 28): today's and the coming days' meals of the canteen picked last, from the Studierendenwerk's own
 * plan (docs/mensa.md). A meal is a row: its parts, vegan or vegetarian in green or its meats, the counter, the student price and
 * the allergens; buffets, sides and desserts close the day in one line. The next day the student can eat at leads, with the
 * accent's edge: today, after its food tomorrow (today then one folded row above it). One rule on every device: the days of the
 * first row are open and the days after it fold under it, across the width, each naming its meals; a phone's row is the leading
 * day, an iPad's the next two or three side by side (the iPad showed every day open while the iPhone folded all but the first,
 * review o4; a folded day in the grid hung half empty beside a taller card). The plan loads when the page
 * opens (every 30 minutes, each new day, on a pull); a failed fetch keeps the last plan and the line beside the canteen says why.
 */
export function MensaScreen() {
  const mensa = useSnapshotSelector((s) => s.mensa);
  const actions = useActions();
  const { today, now } = useNow();
  const { regular, wide, largeText } = useLayout();
  const canteen = canteenOf(mensa.canteen) ?? CANTEENS[0]!;
  const plan = mensa.plans[canteen.id];
  const loading = mensa.loading.has(canteen.id);
  // When the page comes into view, and on a new day: a page left open overnight shows the new day's plan in the morning.
  // The focus effect loads on the way in (and on a switch of canteen); the day's effect only when the day turns, so opening the
  // page asks once, not twice.
  useFocusEffect(useCallback(() => void actions.mensa.loadMensa(canteen.id), [actions, canteen.id]));
  const day = useRef(today);
  useEffect(() => {
    if (day.current === today) return;
    day.current = today;
    void actions.mensa.loadMensa(canteen.id);
  }, [actions, canteen.id, today]);
  const status = mensaStatus(plan, loading, today);
  // Once today's food is over, today folds above the days ahead, on a phone and an iPad alike.
  const shown = shownDays(openDays(canteen, plan?.days ?? []), today, servingOver(canteen, now));
  const columns = wide ? 3 : 2;
  const perRow = regular ? tileColumns(columns, largeText) : 1;
  const open = shown.days.slice(0, perRow);
  // On an iPad the canteen's card takes the row's free cell rather than leaving it empty.
  const aboutInGrid = regular && aboutInRow(shown.days.length, perRow);
  const about = <About key="about" canteen={canteen} skipped={plan?.skipped ?? 0} />;
  const opening = openingToday(canteen, now);
  const head = (
    <View style={styles.head}>
      <View style={styles.headLine}>
        <MenuButton
          label="Mensa"
          value={canteen.id}
          options={CANTEEN_OPTIONS}
          onChange={(id) => void actions.mensa.chooseCanteen(id)}
        />
        <Txt variant="meta" tone={status.warn ? "warn" : "muted"} tabular style={styles.status}>
          {status.text}
        </Txt>
      </View>
      {/* The accent only while it is open: "Geöffnet 11:30–14:00" in it read as open now in the morning too (review o3). */}
      <Txt
        variant="meta"
        tone={opening.state === "now" ? "accentText" : canteen.closed ? "warn" : "muted"}
        weight={opening.state === "now" ? "semibold" : undefined}
        tabular
      >
        {opening.text}
      </Txt>
    </View>
  );
  return (
    <Screen head={{ title: "Mensa", below: head }} onRefresh={() => actions.mensa.loadMensa(canteen.id, true)}>
      {shown.days.length || shown.over ? (
        <>
          {/* The line under the canteen already says when it is closed today. */}
          {shown.todayMissing && !opening.closedToday ? <Txt tone="muted">Heute kein Speiseplan.</Txt> : null}
          {shown.over ? <DayMeals key={`over-${shown.over.date}`} day={shown.over} folded /> : null}
          {/* The first day leads (the next meals the student can have); the first row is open, the days after it fold. */}
          {regular ? (
            <TileGrid columns={columns}>
              {open.map((day, index) => (
                <DayMeals key={`${day.date}-${index === 0}`} day={day} lead={index === 0} />
              ))}
              {aboutInGrid ? about : null}
            </TileGrid>
          ) : (
            open.map((day, index) => <DayMeals key={`${day.date}-${index === 0}`} day={day} lead={index === 0} />)
          )}
          {shown.days.slice(perRow).map((day) => (
            <DayMeals key={`${day.date}-later`} day={day} folded />
          ))}
        </>
      ) : (
        <NoPlan
          plan={plan}
          loading={loading}
          canteen={canteen}
          onRetry={() => void actions.mensa.loadMensa(canteen.id, true)}
        />
      )}
      {aboutInGrid ? null : about}
    </Screen>
  );
}

/**
 * One day: its meals as rows, then the buffets, sides and desserts in one line. Folded, one row names the meals and opens it.
 * The leading day carries the accent's edge and label (it differed from the others only by its "Heute", review o3).
 */
function DayMeals({ day, folded = false, lead = false }: { day: MealDay; folded?: boolean; lead?: boolean }) {
  const { today } = useNow();
  const { pad } = useLayout();
  const [open, setOpen] = useState(!folded);
  const mains = day.meals.filter((meal) => !meal.side);
  const sides = day.meals.filter((meal) => meal.side);
  const label = dayLabel(day.date, today);
  if (!open) {
    return (
      <RowGroup label={label} now={lead}>
        <DenseRow
          title={wholeWords(joinParts(...(mains.length ? mains : sides).map((meal) => meal.parts[0])), WHOLE_WORD)}
          end={{ kind: "disclosure", open: false }}
          onPress={() => setOpen(true)}
          accessibilityLabel={foldedDayLabel(label, mains.length)}
        />
      </RowGroup>
    );
  }
  return (
    <RowGroup label={label} now={lead}>
      {mains.map((meal, index) => {
        const allergens = allergenText(meal);
        return (
          <DenseRow
            key={index}
            title={wholeWords(meal.parts.join(", "), WHOLE_WORD)}
            states={mealStates(meal)}
            meta={keepParts(caption(lineLabel(meal)))}
            value={meal.studentPrice === null ? undefined : euro(meal.studentPrice)}
            below={
              allergens ? (
                <Txt variant="small" tone="faint">
                  {allergens}
                </Txt>
              ) : undefined
            }
          />
        );
      })}
      {sides.length ? (
        <View key="sides" style={[styles.sides, { paddingHorizontal: pad }]}>
          <Txt variant="meta" tone="muted">
            {wholeWords(`Dazu: ${joinParts(...sides.map(sideText))}`, WHOLE_WORD)}
          </Txt>
        </View>
      ) : null}
    </RowGroup>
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

/** Where the canteen is, the plan on the Studierendenwerk's site, and whose the allergen marks are. */
function About({ canteen, skipped }: { canteen: Canteen; skipped: number }) {
  return (
    <View style={styles.about}>
      <RowGroup label={canteen.name}>
        <DenseRow
          title={canteen.address.street}
          meta={keepParts(
            caption(joinParts(`${canteen.address.postcode} ${canteen.address.city}`, weeklyOpening(canteen))),
          )}
          end={{ kind: "maps" }}
          onPress={() => void openAddress(canteen.address, Platform.OS, (url) => Linking.openURL(url))}
          accessibilityLabel={`${canteen.name}, ${canteen.address.street}, in Karten öffnen`}
        />
        <DenseRow
          title="Beim Studierendenwerk"
          meta="Speiseplan und Öffnungszeiten"
          end={{ kind: "safari" }}
          onPress={() => openCampusLink(canteen.page)}
        />
      </RowGroup>
      {skipped > 0 ? (
        <Footnote tone="warn">{`${count(skipped, "Eintrag", "Einträge")} des Speiseplans nicht lesbar`}</Footnote>
      ) : null}
      <Footnote>{`Angaben des Studierendenwerks, Öffnungszeiten Stand ${fullDate(canteen.hoursSource.checked)}; verbindlich sind die Allergene an der Ausgabe.`}</Footnote>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { gap: SPACE.xs },
  // The menu's 44 pt reach into the gaps above and below, so the head keeps every page's rhythm (it stood 12 pt lower, review o2).
  headLine: { flexDirection: "row", alignItems: "center", gap: SPACE.m, marginVertical: -(TAP - META_LINE) / 2 },
  status: { flex: 1, textAlign: "right" },
  sides: { paddingVertical: SPACE.s },
  about: { gap: SPACE.s },
});
