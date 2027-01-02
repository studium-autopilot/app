import type { IsoDate, StateExamStatus, StudyData } from "@studium-autopilot/core";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Card, Icon, ICON, ProgressBar, RowGroup, SPACE, Txt, useLayout, useTheme } from "../../ui";
import { ModuleRow } from "./ModuleRow";
import { ADMISSION_NOTE, proofsText, stateExamLine } from "./stateExamText";
import type { ModuleItem } from "./studyModel";

/**
 * Staatsprüfungen: each state exam with the proofs it asks for as a bar, and its next step (the day the application has to be in, a
 * repeat, the grade). One opens the exam itself, where the student enters "angemeldet" once they applied, and the proofs still
 * missing. The count is the student's own ticks; who decides stands under it.
 */
export function StateExams({
  study,
  exams,
  items,
  today,
  onOpen,
}: {
  study: StudyData;
  exams: readonly StateExamStatus[];
  items: readonly ModuleItem[];
  today: IsoDate;
  onOpen: (code: string) => void;
}) {
  const { colors } = useTheme();
  const { pad } = useLayout();
  const [opened, setOpened] = useState<string | null>(null);
  const rows = (codes: readonly string[]) =>
    codes.flatMap((code) => {
      const item = items.find(({ module }) => module.code === code);
      return item ? [<ModuleRow key={code} item={item} onPress={() => onOpen(code)} />] : [];
    });
  return (
    <Card label="Staatsprüfungen" flush>
      {exams.map((exam, index) => {
        const line = stateExamLine(study, exams, index, today);
        if (!line) return null;
        const open = opened === exam.module;
        const proofs = exam.passed ? null : proofsText(exam);
        return (
          <View key={exam.module} style={index > 0 ? [styles.divided, { borderTopColor: colors.border }] : null}>
            <Pressable
              onPress={() => setOpened(open ? null : exam.module)}
              accessibilityRole="button"
              accessibilityState={{ expanded: open }}
              accessibilityLabel={[line.name, proofs, line.next, line.latest].filter(Boolean).join(", ")}
              style={({ pressed }) => [
                styles.head,
                { paddingHorizontal: pad },
                pressed ? { backgroundColor: colors.surface2 } : null,
              ]}
            >
              <View style={styles.line}>
                <Txt variant="title500" style={styles.flex}>
                  {line.name}
                </Txt>
                {proofs ? (
                  <Txt variant="meta" tone="muted" tabular>
                    {proofs}
                  </Txt>
                ) : null}
                <Icon
                  name={open ? "chevron.up" : "chevron.down"}
                  size={ICON.chevron}
                  color={colors.faint}
                  weight="semibold"
                />
              </View>
              {proofs ? <ProgressBar share={1 - exam.missing.length / exam.required.length} /> : null}
              <Txt variant="meta" tone={line.tone} tabular>
                {line.next}
              </Txt>
              {line.latest ? (
                <Txt variant="meta" tone="muted" tabular>
                  {line.latest}
                </Txt>
              ) : null}
            </Pressable>
            {open ? (
              <>
                <RowGroup bare>{rows([exam.module])}</RowGroup>
                {exam.applyBy !== undefined ? (
                  <Txt variant="small" tone="muted" style={[styles.hint, { paddingHorizontal: pad }]}>
                    {`Antrag gestellt? Dann trag ${line.name} als „angemeldet“ ein.`}
                  </Txt>
                ) : null}
                {exam.missing.length && !exam.passed ? (
                  <>
                    <Txt variant="label" tone="muted" style={[styles.hint, { paddingHorizontal: pad }]}>
                      Noch nicht abgehakt
                    </Txt>
                    <RowGroup bare>{rows(exam.missing)}</RowGroup>
                  </>
                ) : null}
              </>
            ) : null}
          </View>
        );
      })}
      <View style={[styles.divided, styles.note, { borderTopColor: colors.border, paddingHorizontal: pad }]}>
        <Txt variant="small" tone="muted">
          {ADMISSION_NOTE}
        </Txt>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  divided: { borderTopWidth: StyleSheet.hairlineWidth },
  head: { paddingVertical: SPACE.m, gap: 6, minHeight: 44 },
  line: { flexDirection: "row", alignItems: "center", gap: SPACE.s },
  flex: { flex: 1 },
  hint: { paddingVertical: SPACE.s },
  note: { paddingVertical: SPACE.s },
});
