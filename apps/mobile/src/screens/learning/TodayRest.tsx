import { isoWeek, type IsoDate, type ModuleCode } from "@studium-autopilot/core";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useSnapshotSelector } from "../../state/store";
import { count, DenseRow, FitRows, joinParts, keepParts, minutes, shortDate, SPACE, Txt, useLayout } from "../../ui";
import { useNow } from "../model/useNow";
import { ChapterSheet } from "./ChapterSheet";
import { chapterMeta } from "./modulePlanModel";
import { PLANNED_THIS_WEEK } from "./planChartModel";
import { todayRest, type RestGroup } from "./todayModel";
import { useCodeBlock } from "./useCodeBlock";

/**
 * A group's name; `dated`, "Diese Woche eingeplant" names its calendar week ("In KW 47 eingeplant"): beside a card showing another week it read
 * as that one's. Not its Sunday: the group is this week's plan, and its rows name their own, later dates ("bis So 06.12.").
 */
function groupLabel(key: RestGroup["key"], today: IsoDate, dated: boolean): string {
  if (key === "late") return "Nachholen";
  return dated ? `In KW ${isoWeek(today).week} eingeplant` : PLANNED_THIS_WEEK;
}

/**
 * Heute's card after today's rows, where its column leaves `height` points (the exam season on a wide iPad): the rest of this week
 * (`todayRest`) in the Lernplan's groups, each under its name with the count and time of what it lists (Nachholen's in the warning
 * colour, as on the Lernplan), as many rows as fit and one naming the rest, which opens them in place; nothing where not one
 * fits. A row says its time and, unless overdue, until when; a tap opens the chapter's sheet. No check: the card's checks tick
 * today's rows, and a chapter is ticked in its sheet or on the Lernplan. `dated`: the groups say until when (`groupLabel`).
 */
export function TodayRest({ height, dated = false }: { height: number; dated?: boolean }) {
  const plan = useSnapshotSelector((s) => s.plan);
  const { today } = useNow();
  const codeBlock = useCodeBlock();
  const [expanded, setExpanded] = useState(false);
  const [open, setOpen] = useState<{ code: ModuleCode; key: string } | null>(null);
  const groups = todayRest(plan);
  const rows = groups.flatMap((group) =>
    group.rows.map((row, index) => ({
      key: row.chapter.key,
      group: index === 0,
      node: (
        <>
          {/* The group's name heads its first row, so the rows that fit never leave a name without its rows. */}
          {index === 0 ? <GroupLabel group={group} name={groupLabel(group.key, today, dated)} /> : null}
          <DenseRow
            title={`${row.chapter.number} ${row.chapter.title}`}
            block={codeBlock(row.module.moduleCode)}
            meta={keepParts(
              joinParts(
                group.key === "due" ? `bis ${shortDate(row.chapter.due, today)}` : null,
                chapterMeta(row.chapter, today),
              ),
            )}
            onPress={() => setOpen({ code: row.module.moduleCode, key: row.chapter.key })}
          />
        </>
      ),
    })),
  );
  if (!rows.length) return null;
  const openModule = open ? plan.modules.find((m) => m.moduleCode === open.code) : undefined;
  return (
    <>
      <FitRows
        rows={rows}
        expanded={expanded}
        onExpand={setExpanded}
        moreLabel={(n) => count(n, "weiteres Kapitel", "weitere Kapitel")}
        height={height}
      />
      <ChapterSheet
        moduleCode={open?.code ?? ""}
        chapter={openModule?.chapters.find((c) => c.key === open?.key) ?? null}
        onClose={() => setOpen(null)}
      />
    </>
  );
}

function GroupLabel({ group, name }: { group: RestGroup; name: string }) {
  const { pad } = useLayout();
  return (
    <View style={[styles.label, { paddingHorizontal: pad }]}>
      <Txt variant="caps" tone="muted" style={styles.name}>
        {name}
      </Txt>
      <Txt variant="meta" tone={group.key === "late" ? "warn" : "muted"} tabular>
        {keepParts(joinParts(count(group.rows.length, "Kapitel", "Kapitel"), minutes(group.minutes)))}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  // As a card's own label line: 12 pt above, 4 under.
  label: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 22,
    gap: SPACE.s,
    paddingTop: SPACE.m,
    paddingBottom: SPACE.xs,
  },
  name: { flex: 1 },
});
