import {
  moduleShortName,
  stateOf,
  type IsoDate,
  type ProgrammeCatalog,
  type StateExamStatus,
  type StudyData,
} from "@studium-autopilot/core";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Card, Icon, ICON, ProgressBar, RowGroup, SPACE, Txt, useLayout, useTheme } from "../../ui";
import { fullDate, joinParts, markValue } from "../../ui/text";
import { ModuleRow } from "./ModuleRow";
import type { ModuleItem } from "./studyModel";

const OFFICE = "das Landesprüfungsamt";

/** Who decides, which for Pharmazie's Erster Abschnitt is the university. */
function admissionNote(catalog: ProgrammeCatalog, exams: readonly StateExamStatus[]): string {
  const own = exams.filter((exam) => exam.decidedBy === "university").map((exam) => nameOf(catalog, exam));
  const who = own.length ? `bei ${own.join(" und ")} der Prüfungsausschuss, danach ${OFFICE}` : OFFICE;
  return `App-Zählung. Über die Zulassung entscheidet ${who}.`;
}

/** "15 / 18 Nachweise" */
function proofsText({ required, missing }: Pick<StateExamStatus, "required" | "missing">): string {
  return `${required.length - missing.length} / ${required.length} Nachweise`;
}

interface StateExamLine {
  name: string;
  /** What comes next: "Antrag bis 10.06.2028"; once it is over "bestanden · 2,5". */
  next: string;
  /** The semester the university's ordinance names, where the exam isn't passed yet. */
  latest?: string;
  tone: "good" | "warn" | "muted";
}

/**
 * The next step of a state exam by the student's own entries. Never that somebody is admitted: the Landesprüfungsamt decides that.
 */
export function stateExamLine(
  study: Pick<StudyData, "catalog" | "modules">,
  exams: readonly StateExamStatus[],
  index: number,
  today: IsoDate,
): StateExamLine | null {
  const exam = exams[index];
  if (!exam) return null;
  const state = stateOf(study.modules, exam.module);
  const before = exams[index - 1];
  const name = moduleShortName(study.catalog, exam.module);
  const latest =
    exam.latest && !exam.latest.met
      ? {
          latest: `${exam.latest.applied ? "Antrag nach der Studienordnung" : "nach der Studienordnung"} spätestens ${fullDate(exam.latest.date)}`,
        }
      : {};
  if (exam.passed) {
    const grade = state?.grade === undefined ? null : markValue(state.grade, study.catalog.grades);
    return { name, next: joinParts("bestanden", grade), tone: "good" };
  }
  if (exam.repeat && exam.decidedBy === "university")
    return { name, next: "nicht bestanden: Wie es weitergeht, sagt dir das Prüfungsamt", ...latest, tone: "warn" };
  if (exam.repeat)
    return {
      name,
      next:
        exam.repeat === "over"
          ? "nicht bestanden: Wie es weitergeht, sagt dir das Landesprüfungsamt"
          : "nicht bestanden: Zur Wiederholung lädt dich das Landesprüfungsamt",
      ...latest,
      tone: "warn",
    };
  if (state?.status === "registered" || state?.status === "running")
    return { name, next: "angemeldet", ...latest, tone: "muted" };
  if (exam.applyBy === undefined)
    return { name, next: before ? `nach dem ${nameOf(study.catalog, before)}` : "offen", ...latest, tone: "muted" };
  const over = exam.applyBy < today;
  return {
    name,
    next: over ? `Antragsfrist war der ${fullDate(exam.applyBy)}` : `Antrag bis ${fullDate(exam.applyBy)}`,
    ...latest,
    tone: over ? "warn" : "muted",
  };
}

const nameOf = (catalog: ProgrammeCatalog, exam: StateExamStatus) => moduleShortName(catalog, exam.module);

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
          {admissionNote(study.catalog, exams)}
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
