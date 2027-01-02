import { isDone, trackRules, unitOf, type EctsSummary, type PlanCheck, type StudyData } from "@studium-autopilot/core";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import {
  Card,
  count,
  decimal,
  Icon,
  ICON,
  joinParts,
  unitName,
  RangeBar,
  RowGroup,
  SPACE,
  Txt,
  useLayout,
  useTheme,
} from "../../ui";
import { ModuleRow } from "./ModuleRow";
import { byBlock, type ModuleItem } from "./studyModel";
import { sumSurplusNotes, surplusNote } from "./surplus";

const span = (min: number, max: number) => (min === max ? `${max}` : `${min}–${max}`);

/**
 * Teile: every block of the student's track as the regulations name it, one line each with a bar of its ECTS (done solid,
 * planned as an outline, the required range as a band) and the numbers in words ("0 / 84 ECTS · 84 geplant"). A block opens
 * its modules, those ahead first, then the passed ones with their grade; modules no block takes are "Weitere". A degree made of
 * parts lists each part's blocks under the part's name, since two subjects' blocks often share one ("Fachwissenschaft"). A block
 * (or blocks under a common limit) with more passed than counts says so and how the student chooses what counts.
 */
export function PartsList({
  study,
  ects,
  plan,
  items,
  onOpen,
}: {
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
  const rules = trackRules(study.catalog, study.profile.track);
  const blocks = [
    ...rules.blocks.map((block) => ({ id: block.id, name: block.name, range: block.ects })),
    ...(groups.some((g) => g.key === "outside")
      ? [{ id: "outside", name: groups.find((g) => g.key === "outside")?.label ?? "", range: null }]
      : []),
  ];
  // Where a part's blocks begin, its name; null for a single programme.
  const partHead = (id: string, index: number): string | null => {
    const owner = rules.parts?.findIndex((part) => part.blocks.includes(id)) ?? -1;
    const before = blocks[index - 1];
    if (owner < 0 || (before && rules.parts?.[owner]?.blocks.includes(before.id))) return null;
    return study.catalog.composition?.parts[owner]?.name ?? null;
  };
  const nameOf = (id: string) => blocks.find((b) => b.id === id)?.name ?? id;
  const sumNotes = sumSurplusNotes(ects, nameOf);
  const ordered = (list: readonly ModuleItem[]) => [
    ...list.filter((i) => !isDone(i.state?.status ?? "open")),
    ...list.filter((i) => isDone(i.state?.status ?? "open")),
  ];

  return (
    <Card label="Teile" flush>
      {blocks.map((block, index) => {
        const counted = ects.blocks.find((b) => b.block === block.id);
        const earned = counted?.earned ?? 0;
        const surplus =
          block.range && counted && counted.done > earned ? surplusNote(counted.done, block.range.max) : null;
        const check = plan.blocks.find((b) => b.block === block.id);
        const planned = Math.max(earned, check?.ects ?? 0);
        const modules = groups.find((g) => g.key === block.id)?.items ?? [];
        const expanded = open === block.id;
        const chosen = check?.count && `${check.count.planned} / ${count(check.count.required, "Modul", "Module")}`;
        const numbers = block.range
          ? joinParts(
              `${decimal(earned)} / ${span(block.range.min, block.range.max)} ${unitName(unitOf(study.catalog), block.range.max)}`,
              planned > earned && `${decimal(planned)} geplant`,
              chosen,
            )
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
              accessibilityLabel={`${block.name}: ${numbers}${surplus ? `. ${surplus}` : ""}`}
              style={({ pressed }) => [
                styles.head,
                { paddingHorizontal: pad },
                pressed ? { backgroundColor: colors.surface2 } : null,
              ]}
            >
              {/* The arrow beside the wrapping line, never in it: it stood alone under "Schlüsselqualifikationen". */}
              <View style={styles.top}>
                <View style={[styles.line, styles.flex]}>
                  <Txt variant="title500" style={styles.flex}>
                    {block.name}
                  </Txt>
                  {/* Shrinks too: a name that alone does is given what the numbers leave and never moves them below it, at large
                      text one letter a line. */}
                  <Txt variant="meta" tone={check?.state === "over" ? "warn" : "muted"} tabular style={styles.shrink}>
                    {numbers}
                  </Txt>
                </View>
                {modules.length ? (
                  <Icon
                    name={expanded ? "chevron.up" : "chevron.down"}
                    size={ICON.chevron}
                    color={colors.faint}
                    weight="semibold"
                  />
                ) : null}
              </View>
              {block.range ? (
                <RangeBar
                  done={earned}
                  planned={planned}
                  min={block.range.min}
                  max={block.range.max}
                  warn={check?.state === "over" || surplus !== null}
                  height={6}
                />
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
        <View
          key={note}
          style={[styles.divided, styles.note, { borderTopColor: colors.border, paddingHorizontal: pad }]}
        >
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
  partHead: { paddingTop: SPACE.m },
  note: { paddingVertical: SPACE.m },
  top: { flexDirection: "row", alignItems: "center", gap: SPACE.s },
  line: { flexDirection: "row", alignItems: "baseline", flexWrap: "wrap", columnGap: SPACE.s },
  flex: { flexGrow: 1, flexShrink: 1 },
  shrink: { flexShrink: 1 },
});
