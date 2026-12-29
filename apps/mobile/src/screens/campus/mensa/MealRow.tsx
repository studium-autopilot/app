import type { Meal } from "@studium-autopilot/uni";
import { useState } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import type { MensaPrefs } from "../../../state/store";
import {
  euro,
  grownWidth,
  Icon,
  ICON,
  LINE_GAP,
  Pill,
  RADIUS,
  SPACE,
  Txt,
  useLayout,
  useTheme,
  wholeWords,
} from "../../../ui";
import { misfits, unknowns } from "./mensaFilter";
import { allergenNames, counterOf, mealFacts, mealLabel, mealNames, mealTags, priceOf, priceUnit } from "./mensaText";

/** A dish's words move to the next line whole up to this length ("Kartoffelsa-/lat", "Beilagenbuf-/fet", review o2). */
const WHOLE_WORD = 18;

/**
 * One meal as a line of a menu card: the dish in the display serif with its price on the same line, what comes with it, then what
 * it is (vegan, its meats) and the counter it is served at. A tap opens everything else the feed says of it: both prices, the
 * allergens, the additives, CO₂. A side (a buffet, a dessert) is set smaller. A meal the filter leaves out says why.
 */
export function MealRow({ meal, prefs }: { meal: Meal; prefs: MensaPrefs }) {
  const { colors } = useTheme();
  const { pad } = useLayout();
  const [open, setOpen] = useState(false);
  const names = mealNames(meal);
  const counter = counterOf(meal);
  const cents = priceOf(meal, prefs.price);
  const unit = priceUnit(meal);
  const reasons = misfits(meal, prefs);
  const gaps = reasons.length ? [] : unknowns(meal, prefs);
  const allergens = allergenNames(meal);
  const tags = mealTags(meal);
  const tone = reasons.length ? "muted" : "text";
  return (
    <View>
      <Pressable
        onPress={() => setOpen((was) => !was)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={mealLabel(meal, prefs.price, [
          ...reasons,
          ...gaps,
          allergens ? `Allergene: ${allergens}` : "",
        ])}
        style={({ pressed }) => [
          styles.row,
          meal.side ? styles.sideRow : null,
          { paddingHorizontal: pad },
          pressed ? { backgroundColor: colors.surface2 } : null,
        ]}
      >
        <View style={styles.words}>
          <Txt variant={meal.side ? "denseTitle" : "section"} tone={tone}>
            {wholeWords(names.dish, WHOLE_WORD)}
          </Txt>
          {names.with ? (
            <Txt variant={meal.side ? "meta" : "body"} tone="muted" style={meal.side ? null : styles.with}>
              {wholeWords(names.with, WHOLE_WORD)}
            </Txt>
          ) : null}
          {tags.length || counter ? (
            <View style={styles.tags}>
              {tags.map((tag) => (
                <Pill key={tag.label} label={tag.label} tone={tag.tone} symbol={tag.symbol} />
              ))}
              {counter ? (
                <Txt variant="meta" tone="muted">
                  {counter}
                </Txt>
              ) : null}
            </View>
          ) : null}
          {[...reasons, ...gaps].map((line) => (
            <Txt key={line} variant="meta" tone="warn" weight="semibold">
              {line}
            </Txt>
          ))}
          {allergens && !open ? (
            <Txt variant="small" tone="faint" style={styles.allergens}>
              {`Allergene: ${allergens}`}
            </Txt>
          ) : null}
        </View>
        <View style={[styles.end, meal.side ? null : styles.priceLine]}>
          <Txt variant={meal.side ? "denseTitle" : "rowTitle"} tone={cents === null ? "faint" : tone} tabular>
            {cents === null ? "– €" : euro(cents)}
            {unit ? (
              <Txt variant="small" tone="muted">
                {` ${unit}`}
              </Txt>
            ) : null}
          </Txt>
          <View style={styles.chevron}>
            <Icon
              name={open ? "chevron.up" : "chevron.down"}
              size={ICON.chevron}
              color={colors.faint}
              weight="semibold"
            />
          </View>
        </View>
      </Pressable>
      {open ? <Facts meal={meal} /> : null}
    </View>
  );
}

/** What the feed says of a meal, one line per fact. */
function Facts({ meal }: { meal: Meal }) {
  const { colors } = useTheme();
  const { pad } = useLayout();
  const { fontScale } = useWindowDimensions();
  return (
    <View style={[styles.facts, { backgroundColor: colors.surface2, marginHorizontal: pad, marginBottom: pad }]}>
      {mealFacts(meal).map((fact) => (
        <View key={fact.label} style={styles.fact} accessible>
          <Txt variant="meta" tone="muted" style={{ width: grownWidth(FACT_LABEL, fontScale) }}>
            {fact.label}
          </Txt>
          <Txt variant="meta" tabular style={styles.factText}>
            {fact.text}
          </Txt>
        </View>
      ))}
    </View>
  );
}

/** Room for "Beschäftigte, Gäste" on one line. */
const FACT_LABEL = 124;

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: SPACE.m, paddingVertical: SPACE.m },
  sideRow: { paddingVertical: SPACE.s },
  words: { flex: 1, minWidth: 0, gap: LINE_GAP },
  with: { fontSize: 15, lineHeight: 20 },
  tags: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: SPACE.s,
    rowGap: SPACE.xs,
    marginTop: LINE_GAP,
  },
  allergens: { marginTop: LINE_GAP },
  end: { alignItems: "flex-end" },
  // The dish's serif line is taller than the price's: both stand on one baseline.
  priceLine: { paddingTop: LINE_GAP },
  chevron: { flex: 1, justifyContent: "flex-end", paddingTop: SPACE.s },
  facts: { borderRadius: RADIUS.control, padding: SPACE.m, gap: SPACE.xs },
  fact: { flexDirection: "row", gap: SPACE.s },
  factText: { flex: 1, minWidth: 0 },
});
