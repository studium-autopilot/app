import type { ModuleCode } from "@studium-autopilot/core";
import { useState } from "react";
import { View } from "react-native";
import { useActions, useSnapshot } from "../../state/store";
import { Card } from "../../ui/Card";
import { DenseRow } from "../../ui/DenseRow";
import { EmptyState } from "../../ui/EmptyState";
import { joinParts, keepParts, shortDate } from "../../ui/format";
import { RowGroup } from "../../ui/RowGroup";
import { Screen } from "../../ui/Screen";
import { useLayout } from "../../ui/useLayout";
import { useNow } from "../model/useNow";
import { ChapterSheet, setChapter } from "./ChapterSheet";
import { chapterMeta } from "./modulePlanModel";
import { PlanChart } from "./PlanChart";
import { catchUpChapters, overdueModules, weekChapters } from "./planChartModel";
import { planWeeks } from "./planWeeksModel";
import { useCodeBlock } from "./useCodeBlock";
import { WeekTimeMenu } from "./WeekTimeMenu";

/**
 * Stunden je Woche, the Lernplan's planning detail one row away from it: the hours the coming weeks ask for up to the exams, and
 * under the chart the picked week's chapters to tick (the plugin's "gewählte Woche", `weekChapters`): the overdue ones its
 * "nachholen" stands for, those due in it, then those its hours work on that are due later ("bis So 22.11."). The chart takes
 * 40 % of an iPad's height (`tall`); its line for the week heads them, with the week's time menu; a tap opens a chapter's sheet,
 * the time stands beside the check on an iPad.
 */
export function PlanWeeksScreen() {
  const { plan } = useSnapshot();
  const actions = useActions();
  const { today } = useNow();
  const codeBlock = useCodeBlock();
  const { pad } = useLayout();
  const [open, setOpen] = useState<{ code: ModuleCode; key: string } | null>(null);
  // The catch-up as the page opened: worked out again on every tick, a ticked chapter left its week and the next overdue one
  // moved in under the finger (review 12.11.). Ticked, a chapter stays where it was, checked.
  const [held] = useState(() => catchUpChapters(plan.modules));
  const chart = plan.chart;
  if (!chart || !planWeeks(chart, overdueModules(plan.modules), today)) {
    return (
      <Screen head={{ title: "Stunden je Woche", back: true }}>
        <EmptyState text="Bis zu den Prüfungen ist nichts mehr geplant." />
      </Screen>
    );
  }
  const openModule = open ? plan.modules.find((m) => m.moduleCode === open.code) : undefined;
  const catchUp = held.length ? held : catchUpChapters(plan.modules);
  const at = (code: ModuleCode, i: number) => {
    const module = plan.modules.find((m) => m.moduleCode === code);
    const chapter = module?.chapters[i];
    return module && chapter ? [{ module, chapter }] : [];
  };
  const week = (index: number) => {
    const late = chart.currentWeek >= 0 ? (catchUp[index - chart.currentWeek] ?? []) : [];
    const rows = weekChapters(plan.modules, chart, index, late).flatMap((r) => at(r.moduleCode, r.chapter).map((row) => ({ ...row, later: r.later })));
    if (!rows.length) return null;
    // The rows reach the card's edges, their text at the card's own inset (inside the card's padding they stood twice indented).
    return (
      <View style={{ marginHorizontal: -pad }}>
        <RowGroup bare>
          {rows.map(({ module, chapter, later }) => (
            <DenseRow
              key={chapter.key}
              title={`${chapter.number} ${chapter.title}`}
              block={codeBlock(module.moduleCode)}
              states={chapter.share < 1 && chapter.flags.overdue ? [{ label: "überfällig", tone: "warn" }] : undefined}
              // A chapter the week works on but that is due later says when (review o2 #10: the week's line and list must agree).
              meta={keepParts(joinParts(later ? `bis ${shortDate(chapter.due, today)}` : null, chapterMeta(chapter, today)))}
              inline
              end={{ kind: "check", checked: chapter.share >= 1, onToggle: () => setChapter(actions, module.moduleCode, chapter, chapter.share < 1), label: "Kapitel abhaken" }}
              onPress={() => setOpen({ code: module.moduleCode, key: chapter.key })}
            />
          ))}
        </RowGroup>
      </View>
    );
  };
  return (
    <>
      <Screen head={{ title: "Stunden je Woche", back: true }}>
        <Card>
          <PlanChart chart={chart} modules={plan.modules} renderWeek={week} tall weekAction={(monday) => <WeekTimeMenu monday={monday} />} />
        </Card>
      </Screen>
      <ChapterSheet
        moduleCode={open?.code ?? ""}
        chapter={openModule?.chapters.find((c) => c.key === open?.key) ?? null}
        onClose={() => setOpen(null)}
      />
    </>
  );
}
