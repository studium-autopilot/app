import { mondayOf, type SemesterName } from "@studium-autopilot/core";
import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import type { PlanModule } from "../../services/planView";
import { useActions, useSnapshot } from "../../state/store";
import { Button } from "../../ui/Button";
import { DenseRow } from "../../ui/DenseRow";
import { cardKinds, cardsForToday, count, joinParts, shortDate } from "../../ui/format";
import { PLAN_STATUS_LABEL, PLAN_STATUS_TONE } from "../../ui/labels";
import { RowGroup } from "../../ui/RowGroup";
import { SPACE } from "../../ui/theme";
import { useLayout } from "../../ui/useLayout";
import { useTheme } from "../../ui/useTheme";
import { moduleShort } from "../model/modules";
import { useNow } from "../model/useNow";
import { AssistantChangesLine } from "./AssistantChangesLine";
import { LearningToday } from "./LearningToday";
import { ModuleBars } from "./ModuleBars";
import { chapterCounts, overdueModules, standing, understoodOf } from "./planChartModel";
import { PlanHeadline } from "./PlanHeadline";
import { PlanList } from "./PlanList";
import { planWeeks } from "./planWeeksModel";
import { useCodeBlock } from "./useCodeBlock";
import { WeekRest } from "./WeekRest";

/**
 * The Lernplan page, ranked by size and place (Philip, 12.11.: "No visual hierarchy"): first a bar per module with its chapters
 * and how far the plan wanted them by today (`ModuleBars`, Philip, 05.12.); what a linked assistant changed, while it can be
 * undone (`AssistantChangesLine`); then where the student stands, the one
 * large serif on the page with the way back into the plan and, once per semester, the question it raises; then the student's work
 * in time order: today (`LearningToday`), the rest of this week (`WeekRest`), and one group with today's cards and the hours of
 * the weeks to the exams (`PlanWeeksScreen`), each a row to its page; beside it on a wide iPad, under it elsewhere, the modules:
 * a row per module with a plan, then those without (`PlanList`). In time order on the left and by module on the right, the two
 * columns end close together (review o4 #7: the left one ended 190 pt above the right). The hours of the weeks are a row on
 * every device (Philip, 17.11.: the chart across a wide iPad's page goes, a better picture of them comes later). Colour stays in
 * the state words.
 */
export function PlanOverview() {
  const { plan } = useSnapshot();
  const { wide, gap, stack } = useLayout();
  const doing = (
    <View style={{ gap: stack }}>
      <LearningToday heading />
      <WeekRest />
      <Links />
    </View>
  );
  const modules = (
    <View style={{ gap }}>
      <Modules />
      <PlanList />
    </View>
  );
  return (
    <>
      <ModuleBars />
      <AssistantChangesLine inset />
      <Standing />
      {wide && plan.modules.length ? (
        <View style={[styles.columns, { gap }]}>
          <View style={styles.doing}>{doing}</View>
          <View style={styles.side}>{modules}</View>
        </View>
      ) : (
        <>
          {doing}
          {modules}
        </>
      )}
    </>
  );
}

/** The page's headline (`PlanHeadline`), and the once-per-semester question beside it on a wide iPad, under it elsewhere. */
function Standing() {
  const { plan } = useSnapshot();
  const { today } = useNow();
  const { pad, wide } = useLayout();
  if (!plan.modules.length) return null;
  const state = plan.chart ? standing(plan.modules, plan.chart, today) : null;
  if (!state && !plan.askStart) return null;
  return (
    <View style={[wide ? styles.headWide : styles.head, { paddingHorizontal: pad }]}>
      {state ? <PlanHeadline state={state} /> : null}
      {plan.askStart ? <StartButtons semester={plan.askStart} modules={plan.modules} /> : null}
    </View>
  );
}

/**
 * Asked once per semester of a student whose plan counts from the semester's start and so looks behind: plan from this week on,
 * or tick what is learned already (the first module that is behind opens). Beside the headline that says how far behind; the
 * second a quiet button, so the recommended one is the only tinted thing there.
 */
function StartButtons({ semester, modules }: { semester: SemesterName; modules: readonly PlanModule[] }) {
  const actions = useActions();
  const { today } = useNow();
  const first = modules.find((m) => m.status.kind === "behind");
  return (
    <View style={styles.buttons}>
      <Button label="Ab heute planen" variant="recommended" onPress={() => void actions.setPlanSettings({ start: { semester, from: mondayOf(today) } })} />
      <Button
        label="Schon gelernt"
        variant="quiet"
        onPress={() => {
          void actions.setPlanSettings({ start: { semester, from: null } });
          if (first) router.push({ pathname: "/lernplan/[code]", params: { code: first.moduleCode } });
        }}
      />
    </View>
  );
}

/** A row per module with a plan: what the headline sums, one tap from each module's own plan. */
function Modules() {
  const { plan } = useSnapshot();
  if (!plan.modules.length) return null;
  return (
    <RowGroup>
      {plan.modules.map((module) => (
        <ModuleRow key={module.moduleCode} module={module} />
      ))}
    </RowGroup>
  );
}

/**
 * A module: code block, short name, its state as coloured words ("3 überfällig" in place of "hinterher"), how many chapters are
 * understood and the exam ("ca." while estimated); opens its plan, where its chapters stand as a strip.
 */
function ModuleRow({ module }: { module: PlanModule }) {
  const { study } = useSnapshot();
  const { today } = useNow();
  const codeBlock = useCodeBlock();
  const counts = chapterCounts(module.chapters);
  const { kind } = module.status;
  const states = [
    ...(kind === "behind" ? [] : [{ label: PLAN_STATUS_LABEL[kind], tone: PLAN_STATUS_TONE[kind] }]),
    ...(counts.overdue ? [{ label: `${counts.overdue} überfällig`, tone: "warn" as const }] : []),
  ];
  return (
    <DenseRow
      title={moduleShort(study.catalog, module.moduleCode)}
      block={codeBlock(module.moduleCode)}
      states={states}
      meta={joinParts(understoodOf(counts), `Prüfung ${module.examEstimated ? "ca. " : ""}${shortDate(module.exam, today)}`)}
      end={{ kind: "chevron" }}
      onPress={() => router.push({ pathname: "/lernplan/[code]", params: { code: module.moduleCode } })}
    />
  );
}

/** "13 Wochen bis Fr 12.02.": how many weeks "Stunden je Woche" draws and up to which exam; null once they are over. */
function useWeeksMeta(): string | null {
  const { plan } = useSnapshot();
  const { today } = useNow();
  const weeks = plan.chart ? planWeeks(plan.chart, overdueModules(plan.modules), today) : null;
  if (!weeks) return null;
  const last = plan.modules.reduce((latest, m) => (m.exam > latest ? m.exam : latest), plan.modules[0]?.exam ?? today);
  return `${count(weeks.weeks.length, "Woche", "Wochen")} bis ${shortDate(last, today)}`;
}

/**
 * The rows to the Lernplan's other pages, after the week: **Karteikarten** with today's cards in the one phrase of every page
 * ("15 Karten für heute" in the accent, "2 neu · 1 lernen · 12 fällig"), and **Stunden je Woche** with how many weeks it draws
 * and up to which exam, no hours: its catch-up hours count another span than the groups above it, and two numbers for one thing
 * on a screen disagree (review 12.11.).
 */
function Links() {
  const { learning } = useSnapshot();
  const { categories } = useTheme();
  const weeks = useWeeksMeta();
  const { due } = learning;
  const cards = due.new + due.review + due.learning;
  if (!weeks && !cards) return null;
  return (
    <RowGroup>
      {cards ? (
        <DenseRow
          key="cards"
          title="Karteikarten"
          block={{ symbol: "rectangle.stack", color: categories.learning }}
          states={[{ label: cardsForToday(cards), tone: "accent" }]}
          meta={cardKinds({ new: due.new, learning: due.learning, review: due.review })}
          end={{ kind: "chevron" }}
          onPress={() => router.push("/karteikarten")}
        />
      ) : null}
      {weeks ? (
        <DenseRow
          key="weeks"
          title="Stunden je Woche"
          block={{ symbol: "chart.bar.xaxis", color: categories.learning }}
          meta={weeks}
          end={{ kind: "chevron" }}
          onPress={() => router.push("/lernplan/wochen")}
        />
      ) : null}
    </RowGroup>
  );
}

const styles = StyleSheet.create({
  head: { gap: SPACE.s },
  headWide: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", columnGap: SPACE.xxl, rowGap: SPACE.s },
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.s },
  columns: { flexDirection: "row", alignItems: "flex-start" },
  doing: { flex: 7, minWidth: 0 },
  side: { flex: 5, minWidth: 0 },
});
