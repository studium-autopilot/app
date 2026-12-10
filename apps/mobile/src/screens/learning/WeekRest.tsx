import type { ModuleCode } from "@studium-autopilot/core";
import { Fragment, useEffect, useState, type ReactNode } from "react";
import { useWindowDimensions, View } from "react-native";
import type { PlanChapter, PlanModule } from "../../services/planView";
import { useActions, useSnapshot } from "../../state/store";
import { BLOCK, DenseRow } from "../../ui/DenseRow";
import { joinParts, keepParts, minutes, shortDate } from "../../ui/format";
import { RowGroup } from "../../ui/RowGroup";
import { Txt } from "../../ui/Text";
import { grownWidth } from "../../ui/textRoom";
import { SPACE } from "../../ui/theme";
import { useLayout } from "../../ui/useLayout";
import { useNow } from "../model/useNow";
import { ChapterSheet, setChapter } from "./ChapterSheet";
import { chapterMeta } from "./modulePlanModel";
import { heldToday, restLine, restOfWeek } from "./planChartModel";
import { useCodeBlock } from "./useCodeBlock";

type Row = { module: PlanModule; chapter: PlanChapter; later: boolean; after?: number };
type Part = { key: "late" | "due"; label: string; rows: Row[] };

/**
 * Lernplan under Heute: the rest of this week (`restOfWeek`: what today's rows leave of it) in two
 * groups by why it is due, so the reason stands once in the group's label instead of on every row: **Nachholen**, every overdue
 * chapter in the order they fell due (the plugin's "Von früher"), its count and time in the warning colour; then **Noch diese
 * Woche**, those due by Sunday and those the week works on that fall due later ("bis So 22.11.", as Heute's rows say it). A
 * chapter due this week that today covers in part says what is left ("Rest nach heute 2 Std."); one due later stays in Heute. Rows to
 * tick, a ticked one keeps its place while the page is open; a tap opens the chapter's sheet; on an iPad the time stands beside
 * the check (`inline`). Open where the modules stand beside them (a wide iPad); elsewhere each group is one row under its own name
 * that opens it in place and, open, heads its rows and folds them again, so the modules follow today's rows on the first screen.
 */
export function WeekRest() {
  const { plan } = useSnapshot();
  const actions = useActions();
  const { today } = useNow();
  const { wide } = useLayout();
  const { fontScale } = useWindowDimensions();
  const codeBlock = useCodeBlock();
  const [unfolded, setUnfolded] = useState<ReadonlySet<Part["key"]>>(new Set());
  const [open, setOpen] = useState<{ code: ModuleCode; key: string } | null>(null);
  // Overdue chapters seen open while the page is open: ticked, they stay where they were, checked, instead of leaving a gap.
  const [kept, setKept] = useState<ReadonlySet<string>>(new Set());
  const overdueOpen = plan.modules
    .flatMap((m) => m.chapters.filter((c) => c.flags.overdue && c.share < 1 - 1e-6).map((c) => c.key))
    .join("|");
  useEffect(() => {
    const keys = overdueOpen ? overdueOpen.split("|") : [];
    setKept((before) => (keys.every((k) => before.has(k)) ? before : new Set([...before, ...keys])));
  }, [overdueOpen]);
  if (!plan.chart) return null;
  const picks = [...plan.today, ...plan.done];
  const rows = restOfWeek(plan.modules, plan.chart, picks, kept).flatMap((r): Row[] => {
    const module = plan.modules.find((m) => m.moduleCode === r.moduleCode);
    const chapter = module?.chapters[r.chapter];
    return module && chapter ? [{ module, chapter, later: r.later, after: r.after }] : [];
  });
  const parts: Part[] = [
    { key: "late" as const, label: "Nachholen", rows: rows.filter((r) => r.chapter.flags.overdue) },
    { key: "due" as const, label: "Noch diese Woche", rows: rows.filter((r) => !r.chapter.flags.overdue) },
  ].filter((part) => part.rows.length);
  if (!parts.length) return null;
  const held = heldToday(plan.modules, plan.chart, picks);
  const line = (part: Part) => restLine(part.rows, held[part.key]);
  const rest = ({ chapter, after }: Row) =>
    after !== undefined && chapter.share < 1 - 1e-6 ? `Rest nach heute ${minutes(Math.max(5, Math.round((chapter.minutes * (1 - Math.max(chapter.share, after))) / 5) * 5))}` : null;
  const chapterRows = (part: Part) =>
    part.rows.map((row) => (
      <DenseRow
        key={row.chapter.key}
        title={`${row.chapter.number} ${row.chapter.title}`}
        block={codeBlock(row.module.moduleCode)}
        meta={keepParts(joinParts(row.later ? `bis ${shortDate(row.chapter.due, today)}` : null, rest(row) ?? chapterMeta(row.chapter, today)))}
        inline
        end={{
          kind: "check",
          checked: row.chapter.share >= 1,
          onToggle: () => setChapter(actions, row.module.moduleCode, row.chapter, row.chapter.share < 1),
          label: "Kapitel abhaken",
        }}
        onPress={() => setOpen({ code: row.module.moduleCode, key: row.chapter.key })}
      />
    ));
  const group = (part: Part) => {
    const sum = line(part);
    return (
      <RowGroup
        key={part.key}
        label={part.label}
        accessory={
          <Txt variant="meta" tone={sum.done ? "good" : part.key === "late" ? "warn" : "muted"} tabular>
            {keepParts(sum.text)}
          </Txt>
        }
      >
        {chapterRows(part)}
      </RowGroup>
    );
  };
  // Narrow: a group is a row under its name; open, it heads its rows. Folded groups next to each other share one frame.
  const head = (part: Part, isOpen: boolean) => {
    const sum = line(part);
    // Coloured as the open group's line: Nachholen's count in the warning colour, "geschafft" in the done one.
    const tone = sum.done ? ("good" as const) : part.key === "late" ? ("warn" as const) : null;
    return (
      <DenseRow
        key={part.key}
        title={part.label}
        leading={<View style={{ width: grownWidth(BLOCK, fontScale) }} />}
        states={tone ? [{ label: sum.text, tone }] : undefined}
        meta={tone ? undefined : sum.text}
        end={{ kind: "disclosure", open: isOpen }}
        onPress={() => setUnfolded(new Set(isOpen ? [...unfolded].filter((k) => k !== part.key) : [...unfolded, part.key]))}
      />
    );
  };
  const blocks: ReactNode[] = [];
  let folded: Part[] = [];
  const flush = () => {
    if (folded.length) blocks.push(<RowGroup key={`folded-${folded[0]!.key}`}>{folded.map((part) => head(part, false))}</RowGroup>);
    folded = [];
  };
  for (const part of parts) {
    if (wide) blocks.push(group(part));
    else if (unfolded.has(part.key)) {
      flush();
      blocks.push(<RowGroup key={part.key}>{[head(part, true), ...chapterRows(part)]}</RowGroup>);
    } else folded.push(part);
  }
  flush();
  const openModule = open ? plan.modules.find((m) => m.moduleCode === open.code) : undefined;
  return (
    <View style={{ gap: SPACE.m }}>
      {blocks.map((block, i) => (
        <Fragment key={i}>{block}</Fragment>
      ))}
      <ChapterSheet moduleCode={open?.code ?? ""} chapter={openModule?.chapters.find((c) => c.key === open?.key) ?? null} onClose={() => setOpen(null)} />
    </View>
  );
}
