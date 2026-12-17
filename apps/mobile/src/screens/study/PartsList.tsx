import { isDone, trackRules, type EctsSummary, type PlanCheck, type StudyData } from "@studium-autopilot/core";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Card } from "../../ui/Card";
import { count, decimal, joinParts } from "../../ui/format";
import { Icon } from "../../ui/Icon";
import { ICON } from "../../ui/iconSize";
import { RangeBar } from "../../ui/RangeBar";
import { RowGroup } from "../../ui/RowGroup";
import { Txt } from "../../ui/Text";
import { SPACE } from "../../ui/theme";
import { useLayout } from "../../ui/useLayout";
import { useTheme } from "../../ui/useTheme";
import { ModuleRow } from "./ModuleRow";
import { byBlock, type ModuleItem } from "./studyModel";
import { sumSurplusNotes, surplusNote } from "./surplus";

const span = (min: number, max: number) => (min === max ? `${max}` : `${min}–${max}`);

/**
 * Teile: every block of the student's track as the regulations name it, one line each with a bar of its ECTS (done solid,
 * planned as an outline, the required range as a band) and the numbers in words ("0 / 84 ECTS · 84 geplant"). A block opens
 * its modules, those ahead first, then the passed ones with their grade; modules no block takes are "Weitere". A block (or blocks
 * under a common limit) with more passed than counts says so and how the student chooses what counts.
 */
export function PartsList({ study, ects, plan, items, onOpen }: {
  study: StudyData;
  ects: EctsSummary;
  plan: PlanCheck;
  items: readonly ModuleItem[];
  onOpen: (code: string) => void;
}) {
  const { colors } = useTheme();
  const { pad } = useLayout();
  const [open, setOpen] = useState<string | null>(null);
  const groups = byBlock(study, items);
  const blocks = [
    ...trackRules(study.catalog, study.profile.track).blocks.map((block) => ({ id: block.id, name: block.name, range: block.ects })),
    ...(groups.some((g) => g.key === "outside") ? [{ id: "outside", name: groups.find((g) => g.key === "outside")?.label ?? "", range: null }] : []),
  ];
  const nameOf = (id: string) => blocks.find((b) => b.id === id)?.name ?? id;
  const sumNotes = sumSurplusNotes(ects, nameOf);
  const ordered = (list: readonly ModuleItem[]) => [...list.filter((i) => !isDone(i.state?.status ?? "open")), ...list.filter((i) => isDone(i.state?.status ?? "open"))];

  return (
    <Card label="Teile" flush>
      {blocks.map((block, index) => {
        const counted = ects.blocks.find((b) => b.block === block.id);
        const earned = counted?.earned ?? 0;
        const surplus = block.range && counted && counted.done > earned ? surplusNote(counted.done, block.range.max) : null;
        const check = plan.blocks.find((b) => b.block === block.id);
        const planned = Math.max(earned, check?.ects ?? 0);
        const modules = groups.find((g) => g.key === block.id)?.items ?? [];
        const expanded = open === block.id;
        const chosen = check?.count && `${check.count.planned} / ${count(check.count.required, "Modul", "Module")}`;
        const numbers = block.range
          ? joinParts(`${decimal(earned)} / ${span(block.range.min, block.range.max)} ECTS`, planned > earned && `${decimal(planned)} geplant`, chosen)
          : count(modules.length, "Modul", "Module");
        return (
          <View key={block.id} style={index > 0 ? [styles.divided, { borderTopColor: colors.border }] : null}>
            <Pressable
              onPress={modules.length ? () => setOpen(expanded ? null : block.id) : undefined}
              accessibilityRole={modules.length ? "button" : undefined}
              accessibilityState={modules.length ? { expanded } : undefined}
              accessibilityLabel={`${block.name}: ${numbers}${surplus ? `. ${surplus}` : ""}`}
              style={({ pressed }) => [styles.head, { paddingHorizontal: pad }, pressed ? { backgroundColor: colors.surface2 } : null]}
            >
              <View style={styles.line}>
                <Txt variant="title500" style={styles.flex}>
                  {block.name}
                </Txt>
                <Txt variant="meta" tone={check?.state === "over" ? "warn" : "muted"} tabular>
                  {numbers}
                </Txt>
                {modules.length ? <Icon name={expanded ? "chevron.up" : "chevron.down"} size={ICON.chevron} color={colors.faint} weight="semibold" /> : null}
              </View>
              {block.range ? (
                <RangeBar done={earned} planned={planned} min={block.range.min} max={block.range.max} warn={check?.state === "over" || surplus !== null} height={6} />
              ) : null}
              {surplus ? (
                <Txt variant="meta" tone="warn">
                  {surplus}
                </Txt>
              ) : null}
            </Pressable>
            {expanded ? (
              <RowGroup bare>
                {ordered(modules).map((item) => (
                  <ModuleRow key={item.module.code} item={item} onPress={() => onOpen(item.module.code)} />
                ))}
              </RowGroup>
            ) : null}
          </View>
        );
      })}
      {sumNotes.map((note) => (
        <View key={note} style={[styles.divided, styles.note, { borderTopColor: colors.border, paddingHorizontal: pad }]}>
          <Txt variant="meta" tone="warn">
            {note}
          </Txt>
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  divided: { borderTopWidth: StyleSheet.hairlineWidth },
  head: { paddingVertical: SPACE.m, gap: 6, minHeight: 44 },
  note: { paddingVertical: SPACE.m },
  line: { flexDirection: "row", alignItems: "baseline", flexWrap: "wrap", columnGap: SPACE.s },
  flex: { flexGrow: 1, flexShrink: 1 },
});
