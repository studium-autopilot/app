import { isDone, trackRules, type EctsSummary, type PlanCheck, type StudyData } from "@studium-autopilot/core";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Card } from "../../ui/Card";
import { count, decimal, joinParts } from "../../ui/format";
import { Icon } from "../../ui/Icon";
import { RangeBar } from "../../ui/RangeBar";
import { RowGroup } from "../../ui/RowGroup";
import { Txt } from "../../ui/Text";
import { SPACE } from "../../ui/theme";
import { useLayout } from "../../ui/useLayout";
import { useTheme } from "../../ui/useTheme";
import { ModuleRow } from "./ModuleRow";
import { byBlock, type ModuleItem } from "./studyModel";

const span = (min: number, max: number) => (min === max ? `${max}` : `${min}–${max}`);

/**
 * Teile: every block of the student's track as the regulations name it, one line each with a bar of its ECTS (done solid,
 * planned as an outline, the required range as a band) and the numbers in words ("0 / 84 ECTS · 84 geplant"). A block opens
 * its modules, those ahead first, then the passed ones with their grade; modules no block takes are "Weitere". A degree made of
 * parts lists each part's blocks under the part's name, since two subjects' blocks often share one ("Fachwissenschaft").
 */
export function PartsList({ study, ects, plan, items, selected, onOpen }: {
  study: StudyData;
  ects: EctsSummary;
  plan: PlanCheck;
  items: readonly ModuleItem[];
  selected: string | null;
  onOpen: (code: string) => void;
}) {
  const { colors } = useTheme();
  const { pad } = useLayout();
  const [open, setOpen] = useState<string | null>(null);
  const groups = byBlock(study, items);
  const rules = trackRules(study.catalog, study.profile.track);
  const blocks = [
    ...rules.blocks.map((block) => ({ id: block.id, name: block.name, range: block.ects })),
    ...(groups.some((g) => g.key === "outside") ? [{ id: "outside", name: groups.find((g) => g.key === "outside")?.label ?? "", range: null }] : []),
  ];
  // Where a part's blocks begin, its name; null for a single programme.
  const partHead = (id: string, index: number): string | null => {
    const owner = rules.parts?.findIndex((part) => part.blocks.includes(id)) ?? -1;
    const before = blocks[index - 1];
    if (owner < 0 || (before && rules.parts?.[owner]?.blocks.includes(before.id))) return null;
    return study.catalog.composition?.parts[owner]?.name ?? null;
  };
  const ordered = (list: readonly ModuleItem[]) => [...list.filter((i) => !isDone(i.state?.status ?? "open")), ...list.filter((i) => isDone(i.state?.status ?? "open"))];

  return (
    <Card label="Teile" flush>
      {blocks.map((block, index) => {
        const earned = ects.blocks.find((b) => b.block === block.id)?.earned ?? 0;
        const check = plan.blocks.find((b) => b.block === block.id);
        const planned = Math.max(earned, check?.ects ?? 0);
        const modules = groups.find((g) => g.key === block.id)?.items ?? [];
        const expanded = open === block.id;
        const chosen = check?.count && `${check.count.planned} / ${count(check.count.required, "Modul", "Module")}`;
        const numbers = block.range
          ? joinParts(`${decimal(earned)} / ${span(block.range.min, block.range.max)} ECTS`, planned > earned && `${decimal(planned)} geplant`, chosen)
          : count(modules.length, "Modul", "Module");
        const head = partHead(block.id, index);
        return (
          <View key={block.id} style={index > 0 ? [styles.divided, { borderTopColor: colors.border }] : null}>
            {head ? (
              <View style={[styles.partHead, { paddingHorizontal: pad }]}>
                <Txt variant="label" tone="muted">
                  {head}
                </Txt>
              </View>
            ) : null}
            <Pressable
              onPress={modules.length ? () => setOpen(expanded ? null : block.id) : undefined}
              accessibilityRole={modules.length ? "button" : undefined}
              accessibilityState={modules.length ? { expanded } : undefined}
              accessibilityLabel={`${block.name}: ${numbers}`}
              style={({ pressed }) => [styles.head, { paddingHorizontal: pad }, pressed ? { backgroundColor: colors.surface2 } : null]}
            >
              <View style={styles.line}>
                <Txt variant="title500" style={styles.flex}>
                  {block.name}
                </Txt>
                <Txt variant="meta" tone={check?.state === "over" ? "warn" : "muted"} tabular>
                  {numbers}
                </Txt>
                {modules.length ? <Icon name={expanded ? "chevron.up" : "chevron.down"} size={12} color={colors.faint} weight="semibold" /> : null}
              </View>
              {block.range ? (
                <RangeBar done={earned} planned={planned} min={block.range.min} max={block.range.max} warn={check?.state === "over"} height={6} />
              ) : null}
            </Pressable>
            {expanded ? (
              <RowGroup bare>
                {ordered(modules).map((item) => (
                  <ModuleRow key={item.module.code} item={item} selected={selected === item.module.code} onPress={() => onOpen(item.module.code)} />
                ))}
              </RowGroup>
            ) : null}
          </View>
        );
      })}
    </Card>
  );
}

const styles = StyleSheet.create({
  divided: { borderTopWidth: StyleSheet.hairlineWidth },
  head: { paddingVertical: SPACE.m, gap: 6, minHeight: 44 },
  partHead: { paddingTop: SPACE.m },
  line: { flexDirection: "row", alignItems: "baseline", flexWrap: "wrap", columnGap: SPACE.s },
  flex: { flexGrow: 1, flexShrink: 1 },
});
