import { router } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import type { PlanModule } from "../../services/planView";
import { useSnapshot } from "../../state/store";
import { Card } from "../../ui/Card";
import { Swatch } from "../../ui/ModuleTag";
import { Txt } from "../../ui/Text";
import { PRESSED_OPACITY, SPACE } from "../../ui/theme";
import { useTheme } from "../../ui/useTheme";
import { moduleShort, useModuleColour } from "../model/modules";
import { useNow } from "../model/useNow";
import { ChapterStrip } from "./ChapterStrip";
import { moduleBar, moduleBarLabel } from "./moduleBarsModel";

/** The strip's cells: tall enough to read as blocks on a phone, the target line reaching past them so it stands out. */
const HEIGHT = 16;
const REACH = 6;
const LINE = 3;

/**
 * Lernplan's first thing (Philip, 05.12.: "selbst auf dem iPhone sofort erkennbar wie weit in allen Fächern"): a bar per module
 * of this semester, one block per chapter in list order. A chapter turns green when it is understood, in whatever order, overdue
 * ones are amber, the rest an outline (`ChapterStrip`, the module page's strip). A line across each bar marks how far the plan
 * wanted the student by today (`moduleBar`), so behind or ahead shows without reading a number. Each bar opens its module's plan.
 */
export function ModuleBars() {
  const { plan } = useSnapshot();
  if (!plan.modules.length) return null;
  return (
    <Card>
      <View style={styles.bars}>
        {plan.modules.map((module) => (
          <Bar key={module.moduleCode} module={module} />
        ))}
      </View>
      <Txt variant="small" tone="muted">
        Grün ist verstanden. Der Strich zeigt, wie weit du laut Plan heute sein solltest.
      </Txt>
    </Card>
  );
}

function Bar({ module }: { module: PlanModule }) {
  const { study } = useSnapshot();
  const { today } = useNow();
  const { colors } = useTheme();
  const colourOf = useModuleColour();
  const bar = moduleBar(module.chapters, today);
  const name = moduleShort(study.catalog, module.moduleCode);
  const gap = module.chapters.length > 24 ? 2 : 3;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${module.moduleCode} ${name}: ${moduleBarLabel(bar)}`}
      onPress={() => router.push({ pathname: "/lernplan/[code]", params: { code: module.moduleCode } })}
      style={({ pressed }) => [styles.bar, pressed ? styles.pressed : null]}
    >
      <View style={styles.head}>
        <Swatch color={colourOf(module.moduleCode)} />
        <Txt variant="label" tabular>
          {module.moduleCode}
        </Txt>
        <Txt variant="small" tone="muted" style={styles.name}>
          {name}
        </Txt>
        <Txt variant="label" tabular>
          {bar.understood}
          <Txt variant="small" tone="muted">{` von ${bar.total}`}</Txt>
        </Txt>
      </View>
      <View style={styles.track}>
        <ChapterStrip chapters={module.chapters} height={HEIGHT} />
        {bar.total ? <TargetLine target={bar.target} total={bar.total} gap={gap} color={colors.text} /> : null}
      </View>
    </Pressable>
  );
}

/**
 * The plan's mark between two cells: slots as wide as the strip's cells over it, the line on the edge of the last one wanted
 * (before the first when none is), in the middle of the gap.
 */
function TargetLine({ target, total, gap, color }: { target: number; total: number; gap: number; color: string }) {
  const at = Math.min(target, total);
  return (
    <View style={[styles.overlay, { gap }]} pointerEvents="none">
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={styles.slot}>
          {at === 0 && i === 0 ? <View style={[styles.line, { left: -LINE / 2, backgroundColor: color }]} /> : null}
          {at > 0 && i === at - 1 ? <View style={[styles.line, { right: -(gap + LINE) / 2, backgroundColor: color }]} /> : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  bars: { gap: SPACE.m },
  bar: { gap: SPACE.xs },
  pressed: { opacity: PRESSED_OPACITY },
  head: { flexDirection: "row", alignItems: "center", gap: SPACE.s },
  name: { flex: 1 },
  track: { paddingVertical: REACH },
  overlay: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, flexDirection: "row" },
  slot: { flex: 1 },
  line: { position: "absolute", top: 0, bottom: 0, width: LINE },
});
