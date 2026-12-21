import {
  areaCheck,
  inPlan,
  isDone,
  stateOf,
  trackRules,
  type ModuleCode,
  type StudyData,
} from "@studium-autopilot/core";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import {
  Card,
  decimal,
  ects,
  Icon,
  ICON,
  joinParts,
  PRESSED_OPACITY,
  RADIUS,
  RangeBar,
  Row,
  SPACE,
  Txt,
  useLayout,
  useTheme,
} from "../../ui";
import { RULE_WORD, ruleLines, span, TAG_LABEL } from "./areaRules";

type ChipLook = "done" | "here" | "elsewhere" | "free";

/** A module code that opens the module: passed (good), counting here (framed), in the plan elsewhere (dashed), or free to take. */
function Chip({ code, look, onPress }: { code: ModuleCode; look: ChipLook; onPress: () => void }) {
  const theme = useTheme();
  const { colors } = theme;
  const style =
    look === "done"
      ? { backgroundColor: theme.tint(colors.good, "chip", colors.card), borderColor: colors.good }
      : look === "here"
        ? { backgroundColor: colors.accentSoft, borderColor: colors.accentText }
        : look === "elsewhere"
          ? { borderColor: colors.borderStrong, borderStyle: "dashed" as const }
          : { borderColor: colors.border };
  const what = { done: "bestanden", here: "zählt hier", elsewhere: "zählt woanders", free: "nicht geplant" }[look];
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${code}, ${what}`}
      hitSlop={{ top: 11, bottom: 11, left: 3, right: 3 }}
      style={({ pressed }) => [styles.chip, style, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
    >
      <Txt variant="small" tone={look === "free" ? "muted" : "text"} tabular>
        {code}
      </Txt>
    </Pressable>
  );
}

/**
 * The areas block (EcoBA: Schwerpunktbereiche): per used area a bar against its range (passed solid, planned lighter, the range
 * as a band) with its side (VWL, BWL) and its modules as codes; the rules as states; folded, every area with all modules it
 * takes, so a student sees what is left to choose.
 */
export function AreasCard({ study, onOpen }: { study: StudyData; onOpen: (code: ModuleCode) => void }) {
  const { colors } = useTheme();
  const { pad } = useLayout();
  const [all, setAll] = useState(false);
  const { catalog, modules: states, profile } = study;
  const check = areaCheck(catalog, states, profile.track);
  const block = trackRules(catalog, profile.track).blocks.find((b) => b.pool.kind === "areas");
  if (!check || block?.pool.kind !== "areas") return null;
  const pool = block.pool;
  const names = (id: string) => catalog.areas.find((area) => area.id === id)?.name ?? id;
  const side = (tags: readonly string[]) =>
    tags
      .map((tag) => TAG_LABEL[tag])
      .filter(Boolean)
      .join(" + ");
  const done = (code: ModuleCode) => isDone(stateOf(states, code)?.status ?? "open");
  const scale = Math.max(...check.used.map((tally) => tally.range.max), 0);
  const lookOf = (code: ModuleCode, here: readonly ModuleCode[]): ChipLook => {
    if (here.includes(code)) return done(code) ? "done" : "here";
    const module = catalog.modules.find((m) => m.code === code);
    return module && inPlan(catalog, module, stateOf(states, code), profile.track) ? "elsewhere" : "free";
  };
  const chips = (codes: readonly ModuleCode[], here: readonly ModuleCode[]) => (
    <View style={styles.chips}>
      {codes.map((code) => (
        <Chip key={code} code={code} look={lookOf(code, here)} onPress={() => onOpen(code)} />
      ))}
    </View>
  );
  return (
    <Card label={block.name}>
      {check.used.length ? (
        check.used.map((tally) => {
          const earned = tally.modules
            .filter(done)
            .reduce((total, code) => total + (catalog.modules.find((m) => m.code === code)?.ects ?? 0), 0);
          return (
            <View key={tally.area.id} style={styles.area}>
              <View style={styles.line}>
                <Txt variant="meta" style={styles.flex}>
                  {tally.area.name}
                  {side(tally.area.tags) ? (
                    <Txt variant="small" tone="muted">
                      {`  ${side(tally.area.tags)}`}
                    </Txt>
                  ) : null}
                </Txt>
                <Txt variant="meta" tone={tally.state === "outOfRange" ? "warn" : "muted"} tabular>
                  {`${decimal(tally.ects)} / ${span(tally.range)}`}
                </Txt>
              </View>
              <RangeBar
                done={earned}
                planned={tally.ects}
                min={tally.range.min}
                max={tally.range.max}
                scale={scale}
                warn={tally.state === "outOfRange"}
              />
              {chips(tally.modules, tally.modules)}
            </View>
          );
        })
      ) : (
        <Txt tone="muted">Noch kein Modul geplant.</Txt>
      )}
      {check.unassigned.length ? (
        <View style={styles.area}>
          <Txt variant="meta" tone="warn">
            Ohne Bereich
          </Txt>
          {chips(check.unassigned, [])}
        </View>
      ) : null}
      {/* A met rule leads with a check, one not met yet with a quiet dash, one past a limit with a warning: an empty circle read as
          a radio button, a control on a fact (review o3). */}
      <View style={styles.rules}>
        {ruleLines(check, pool, names).map((rule) => (
          <View
            key={rule.text}
            style={styles.line}
            accessible
            accessibilityLabel={`${rule.text}, ${RULE_WORD[rule.state]}`}
          >
            <View style={styles.mark}>
              {rule.state === "met" ? (
                <Icon name="checkmark" size={ICON.symbol} color={colors.good} weight="semibold" />
              ) : rule.state === "over" ? (
                <Icon name="exclamationmark.triangle" size={ICON.symbol} color={colors.warn} />
              ) : (
                <Icon name="minus" size={ICON.symbol} color={colors.faint} weight="semibold" />
              )}
            </View>
            <Txt
              variant="meta"
              tone={rule.state === "met" ? "text" : rule.state === "over" ? "warn" : "muted"}
              style={styles.flex}
            >
              {rule.text}
            </Txt>
          </View>
        ))}
      </View>
      {/* Folded, the card ends with this row: its own padding is the card's bottom (review o2: 30 pt under "Alle Bereiche"). */}
      <View style={[styles.fold, { borderColor: colors.border, marginHorizontal: -pad, marginBottom: all ? 0 : -pad }]}>
        <Row
          title="Alle Bereiche"
          end={{
            kind: "node",
            node: (
              <Icon
                name={all ? "chevron.up" : "chevron.down"}
                size={ICON.chevron}
                color={colors.faint}
                weight="semibold"
              />
            ),
          }}
          onPress={() => setAll(!all)}
          accessibilityLabel={`Alle Bereiche, ${all ? "zuklappen" : "aufklappen"}`}
        />
      </View>
      {all
        ? check.areas
            // Elective Studies takes any module: listing them all would be the catalog.
            .filter((tally) => !tally.area.anyModule)
            .map((tally) => {
              const codes = catalog.modules
                .filter((m) => m.countsTowardDegree && m.areas.includes(tally.area.id))
                .map((m) => m.code);
              if (!codes.length) return null;
              return (
                <View key={tally.area.id} style={styles.area}>
                  <Txt variant="meta">
                    {tally.area.name}
                    <Txt variant="small" tone="muted">
                      {`  ${joinParts(side(tally.area.tags), tally.ects ? ects(tally.ects) : null)}`}
                    </Txt>
                  </Txt>
                  {chips(codes, tally.modules)}
                </View>
              );
            })
        : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  area: { gap: 6, marginBottom: SPACE.xs },
  line: { flexDirection: "row", alignItems: "center", gap: SPACE.s },
  flex: { flex: 1 },
  rules: { gap: SPACE.xs, marginTop: SPACE.s },
  mark: { width: 16, alignItems: "center" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: {
    borderWidth: 1,
    borderRadius: RADIUS.day,
    paddingHorizontal: 7,
    paddingVertical: 3,
    minWidth: 44,
    alignItems: "center",
  },
  fold: { borderTopWidth: StyleSheet.hairlineWidth, marginTop: SPACE.xs },
});
