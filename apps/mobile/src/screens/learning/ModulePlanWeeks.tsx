import { useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import type { PlanModule } from "../../services/planView";
import { useActions } from "../../state/store";
import { Card, count, DenseRow, joinParts, keepParts, SPACE, Txt, useLayout, useTheme } from "../../ui";
import { useNow } from "../model/useNow";
import { setChapter } from "./ChapterSheet";
import { chapterMeta, planSections } from "./modulePlanModel";
import { WeekTimeMenu } from "./WeekTimeMenu";

/**
 * The weeks up to the exam in one card (review o1 #14: a card per week, each with its label and "volle Zeit" menu, for one row
 * each): past weeks with everything understood folded into one row, then per week a head on a hairline (its dates, "nichts
 * fällig" where it holds nothing) and its chapters as rows to tick, the time at the right beside the check on an iPad. A week's
 * time is set at the chart's picked week; a week with less time says so in its head, as the menu that sets it back (review o4
 * #10: a clock on every head).
 */
export function Weeks({ module, onOpen }: { module: PlanModule; onOpen: (key: string) => void }) {
  const actions = useActions();
  const { today } = useNow();
  const { colors } = useTheme();
  const [unfolded, setUnfolded] = useState(false);
  const [knownOpen, setKnownOpen] = useState(false);
  const { pad } = useLayout();
  const parts: ReactNode[] = [];
  const chapterRows = (chapters: readonly number[]) =>
    chapters.forEach((i, k) => {
      const chapter = module.chapters[i]!;
      if (k > 0)
        parts.push(
          <View
            key={`rule-${chapter.key}`}
            style={[styles.line, { backgroundColor: colors.border, marginLeft: pad }]}
          />,
        );
      parts.push(
        <DenseRow
          key={chapter.key}
          title={`${chapter.number} ${chapter.title}`}
          states={chapter.share < 1 && chapter.flags.overdue ? [{ label: "überfällig", tone: "warn" }] : undefined}
          meta={keepParts(chapterMeta(chapter, today))}
          inline
          end={{
            kind: "check",
            checked: chapter.share >= 1,
            onToggle: () => setChapter(actions, module.moduleCode, chapter, chapter.share < 1),
            label: "Kapitel abhaken",
          }}
          onPress={() => onOpen(chapter.key)}
        />,
      );
    });
  planSections(module, today, unfolded).forEach((section, index) => {
    if (index > 0) parts.push(<View key={`line-${index}`} style={[styles.line, { backgroundColor: colors.border }]} />);
    if (section.kind === "known") {
      parts.push(
        <DenseRow
          key="known"
          title="Schon vorher verstanden"
          meta={count(section.chapters.length, "Kapitel", "Kapitel")}
          end={{ kind: "disclosure", open: knownOpen }}
          onPress={() => setKnownOpen((open) => !open)}
        />,
      );
      if (knownOpen) chapterRows(section.chapters);
      return;
    }
    if (section.kind === "past") {
      parts.push(
        <DenseRow
          key="past"
          title="Vergangene Wochen"
          states={[{ label: "alles verstanden", tone: "good" }]}
          meta={count(section.weeks, "Woche", "Wochen")}
          end={{ kind: "chevron" }}
          onPress={() => setUnfolded(true)}
        />,
      );
      return;
    }
    // A week without chapters is its header alone, "nichts fällig" beside the week's menu (a card around the one sentence took a
    // row's height). A week without time says so in the menu.
    const nothing =
      section.chapters.length || section.factor === 0 ? null : (
        <Txt variant="meta" tone="muted">
          nichts fällig
        </Txt>
      );
    const menu = section.past || section.factor === 1 ? null : <WeekTimeMenu monday={section.monday} />;
    parts.push(
      <View
        key={`head-${section.monday}`}
        style={[styles.weekHead, { paddingLeft: pad, paddingRight: menu ? pad - SPACE.s : pad }]}
      >
        <Txt variant="caps" tone="muted" style={styles.weekLabel}>
          {keepParts(joinParts(section.label, section.past && "vorbei"))}
        </Txt>
        {nothing}
        {menu}
      </View>,
    );
    chapterRows(section.chapters);
  });
  return parts.length ? <Card flush>{parts}</Card> : null;
}

const styles = StyleSheet.create({
  // One caps line close above its first row, as a group's label sits over its rows; a week's menu may make it taller.
  weekHead: { flexDirection: "row", alignItems: "center", gap: SPACE.s, paddingTop: SPACE.m },
  weekLabel: { flex: 1 },
  line: { height: StyleSheet.hairlineWidth },
});
