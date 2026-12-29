import { ectsSummary, parseDecimalGrade, trackRules, type Block, type OwnCourse } from "@studium-autopilot/core";
import { useState } from "react";
import { Linking, StyleSheet, View } from "react-native";
import { useActions, useSnapshotSelector } from "../../state/store";
import { onlyEdited } from "../../runtime/formEdit";
import { useNow } from "../model/useNow";
import {
  Button,
  decimal,
  ects,
  gradeDraft,
  joinParts,
  Row,
  RowGroup,
  SafariEnd,
  showActionSheet,
  SPACE,
  TextField,
  useLayout,
} from "../../ui";
import { ownCourseGradeField, ownCourseGradeText } from "./targetText";

/** ECTS of one course: halves and tenths as the handbooks give them, at most a whole semester. */
function parseEcts(text: string): number | null {
  const value = text.trim().replace(",", ".");
  if (!/^\d{1,2}(\.\d)?$/.test(value)) return null;
  const number = Number(value);
  return number > 0 && number <= 30 ? number : null;
}

/**
 * The courses a student enters for one `own` block of the regulations (SQ courses on SQ100, languages, credits from abroad): one
 * row each, ticked once passed (unticked means planned), what counts so far, and for SQ100 the university's page on which
 * courses count. A grade field only where the block counts in the Gesamtnote. Long press edits or deletes a course.
 */
export function OwnCourses({ block }: { block: Block }) {
  const study = useSnapshotSelector((s) => s.study);
  const actions = useActions();
  const { pad } = useLayout();
  const { today } = useNow();
  /** The course being changed, as it was when that began. */
  const [editing, setEditing] = useState<OwnCourse | null>(null);
  const [title, setTitle] = useState("");
  const [ectsText, setEctsText] = useState("");
  const [gradeText, setGradeText] = useState("");
  const rules = trackRules(study.catalog, study.profile.track);
  // Courses without a block (SQ courses entered before own courses had one) belong to the track's first own block.
  const first = rules.blocks.find((b) => b.pool.kind === "own")?.id;
  const summary = ectsSummary(study, today).courses.find((c) => c.block === block.id) ?? {
    passed: 0,
    max: block.ects.max,
  };
  const graded = rules.grade.groups.some((group) => group.blocks.includes(block.id));
  const faq =
    block.pool.kind === "own" && block.pool.module !== undefined
      ? study.catalog.sources.find((source) => source.id === "faq")
      : undefined;
  const courses = study.courses
    .filter((course) => (course.block ?? first) === block.id)
    .sort((a, b) => Number(b.passed) - Number(a.passed) || a.title.localeCompare(b.title, "de"));
  const scale = study.catalog.grades;
  const gradeField = ownCourseGradeField(scale);
  const value = parseEcts(ectsText);
  const grade = graded ? parseDecimalGrade(gradeText, scale) : ({ kind: "empty" } as const);
  const ready = title.trim() !== "" && value !== null && grade.kind !== "invalid";

  const save = (course: OwnCourse, patch: Partial<Omit<OwnCourse, "id">>) => {
    const { id, ...rest } = course;
    void actions.study.saveOwnCourse(id, { ...rest, block: block.id, ...patch });
  };
  const fieldsOf = ({ id: _id, ...rest }: OwnCourse) => ({ ...rest, block: block.id });
  const reset = () => {
    setEditing(null);
    setTitle("");
    setEctsText("");
    setGradeText("");
  };
  const submit = () => {
    if (!ready || value === null) return;
    const typed = {
      title: title.trim(),
      ects: value,
      passed: editing?.passed ?? false,
      block: block.id,
      ...(grade.kind === "grade" ? { grade: grade.value } : {}),
    };
    // Another device may have changed the course meanwhile: what the student left alone stays as it is now.
    const now = editing && study.courses.find((course) => course.id === editing.id);
    void actions.study.saveOwnCourse(
      editing?.id ?? null,
      editing && now ? onlyEdited<Omit<OwnCourse, "id">>(typed, fieldsOf(editing), fieldsOf(now)) : typed,
    );
    reset();
  };
  const longPress = (course: OwnCourse) =>
    showActionSheet(
      {
        options: ["Bearbeiten", "Löschen", "Abbrechen"],
        destructiveButtonIndex: 1,
        cancelButtonIndex: 2,
        title: course.title,
      },
      (index) => {
        if (index === 0) {
          setEditing(course);
          setTitle(course.title);
          setEctsText(decimal(course.ects));
          setGradeText(course.grade !== undefined ? gradeDraft(course.grade, scale) : "");
        }
        if (index === 1) void actions.study.deleteOwnCourse(course.id);
      },
    );

  const buttons = (
    <>
      {editing ? <Button label="Abbrechen" variant="quiet" onPress={reset} /> : null}
      <Button label={editing ? "Sichern" : "Hinzufügen"} variant="recommended" onPress={submit} disabled={!ready} />
    </>
  );

  return (
    <>
      <RowGroup label={joinParts(block.name, `${decimal(summary.passed)} von ${decimal(summary.max)} ECTS bestanden`)}>
        {courses.map((course) => (
          <Row
            key={course.id}
            title={course.title}
            meta={joinParts(
              ects(course.ects),
              course.grade !== undefined ? ownCourseGradeText(course.grade, scale) : null,
              course.passed ? "bestanden" : "geplant",
            )}
            end={{
              kind: "check",
              checked: course.passed,
              onToggle: () => save(course, { passed: !course.passed }),
              label: "Bestanden",
            }}
            onLongPress={() => longPress(course)}
          />
        ))}
        {summary.passed > summary.max ? <Row title={`Es zählen höchstens ${ects(summary.max)}.`} /> : null}
        {faq ? (
          <Row
            title="Welche Kurse zählen"
            meta="FAQ des Fachbereichs"
            end={{ kind: "node", node: <SafariEnd /> }}
            onPress={() => void Linking.openURL(faq.url)}
          />
        ) : null}
      </RowGroup>
      <RowGroup label={editing ? "Kurs ändern" : "Kurs hinzufügen"}>
        <View style={[styles.form, { paddingHorizontal: pad }]}>
          <TextField label="Kurs" value={title} onChangeText={setTitle} placeholder="z. B. Präsentieren" />
          <View style={styles.line}>
            <View style={styles.flex}>
              <TextField
                label="ECTS"
                value={ectsText}
                onChangeText={setEctsText}
                placeholder="z. B. 3"
                keyboardType="decimal-pad"
                problem={ectsText !== "" && value === null ? "Eine Zahl bis 30, z. B. 3 oder 1,5." : null}
              />
            </View>
            {graded ? (
              <View style={styles.flex}>
                <TextField
                  label={gradeField.label}
                  value={gradeText}
                  onChangeText={setGradeText}
                  placeholder={gradeField.example}
                  keyboardType="decimal-pad"
                  problem={grade.kind === "invalid" ? gradeField.problem : null}
                />
              </View>
            ) : (
              buttons
            )}
          </View>
          {graded ? <View style={styles.buttons}>{buttons}</View> : null}
        </View>
      </RowGroup>
    </>
  );
}

const styles = StyleSheet.create({
  form: { paddingVertical: SPACE.m, gap: SPACE.m },
  line: { flexDirection: "row", gap: SPACE.s, alignItems: "flex-end" },
  buttons: { flexDirection: "row", gap: SPACE.s, justifyContent: "flex-end" },
  flex: { flex: 1 },
});
