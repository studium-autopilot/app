import {
  catalogModule,
  examOf,
  mayHaveExamDate,
  moduleScale,
  semesterModules,
  stateOf,
  trackRules,
  type ModuleCode,
} from "@studium-autopilot/core";
import { useMemo, type MutableRefObject } from "react";
import { StyleSheet, View } from "react-native";
import { shallowEqual, useSnapshotSelector } from "../../state/store";
import { SPACE, Txt, useLayout, useTheme } from "../../ui";
import { weekDigest } from "../documents/courseWeek";
import { almaModuleState, carriedState } from "../dates/almaEnrollments";
import type { FileSelection } from "../documents/FolderByKind";
import { ModuleFiles, moduleFolderId, ModuleWeekPlan } from "../documents/ModuleIlias";
import { newCount } from "../documents/treeModel";
import { useTreeMemory } from "../documents/useTreeOpen";
import { planElsewhere } from "../model/planElsewhere";
import { useNow } from "../model/useNow";
import { ModuleColumns, useSideBySide } from "./ModuleColumns";
import { moduleHeadline } from "./moduleHeadline";
import { ModuleInfoRow } from "./ModuleInfoRow";
import { ModuleNext } from "./ModuleNext";
import { ModuleParts, nothingFromIlias } from "./ModuleParts";
import { ModuleStanding } from "./ModuleStanding";
import { OwnCourses } from "./OwnCourses";
import { hasExam, moduleAgenda } from "./studyModel";

/**
 * A module's page, the one place for a module (Philip, 11.11.: every entry leads here, as each module note was in Obsidian),
 * with only what a student needs week by week on it (Philip, 30.11.: "too much info on page and screen gets absurdly long").
 * 1. Which module and where it stands: the full name under the title (`ModuleScreen`), then one line (`ModuleStanding`: the
 *    exam's distance and day), which grows into the page's statement once the exam is close, and the status, tapped to change it.
 * 2. Two parts (Philip, 06.12.), the Unterlagen first (Philip, 29.12.). **Überblick**: "Als Nächstes" (`ModuleNext`: the next
 *    class in a card of its own that leads into its Unterlagen, the other dates and this week's row of the course's week
 *    plan), the own courses of a module that stands for them (SQ100), and the row "Modulinfo" (`ModuleInfoRow`: the handbook's
 *    facts, the status, the Kursseite, the literature, Alma, on a page of their own). **Unterlagen** (`ModuleFiles`): ILIAS's
 *    folder tree with the Kursseite on top, what is new marked where it lies, so students who only know ILIAS find their
 *    files. The Lernplan and the cards are ≡'s (Philip: "redundant, not needed" here), and there is no list
 *    "Neu und geändert": the tree's rows carry it.
 * Side by side where the window has the room (`ModuleColumns`, 7 : 5), else a switch picks one (`ModuleParts`).
 */
export function ModuleDetail({
  code,
  selection,
  ownRound,
  release,
}: {
  code: ModuleCode;
  selection?: FileSelection;
  ownRound?: number;
  /** The page calls it as it scrolls: the parts let go of the length they hold across a switch (`ModuleParts`). */
  release?: MutableRefObject<((below: number) => void) | null>;
}) {
  const { study, timetable, documents, enrollments } = useSnapshotSelector(
    (s) => ({ study: s.study, timetable: s.timetable, documents: s.documents, enrollments: s.enrollments }),
    shallowEqual,
  );
  const { today, now } = useNow();
  const { colors } = useTheme();
  const { gap, stack, regular } = useLayout();
  const sideBySide = useSideBySide();
  // The tree's open folders and search outlast a switch to Überblick and a turn between one column and two.
  const tree = useTreeMemory();
  const area = regular ? SPACE.xxl : SPACE.xl;
  const state = stateOf(study.modules, code);
  const agenda = useMemo(
    () => moduleAgenda(study, timetable, code, today, now.minute),
    [study, timetable, code, today, now.minute],
  );
  const running = useMemo(
    () => semesterModules(study, today, timetable).includes(code),
    [study, timetable, code, today],
  );
  const contents = documents.folder(moduleFolderId(code));
  const folders = contents?.folders ?? [];
  const module = catalogModule(study.catalog, code);
  if (!module) return <Txt tone="muted">Dieses Modul steht nicht im Katalog.</Txt>;

  const hasCoursePage = documents.coursePages.some((page) => page.folderId === moduleFolderId(code));
  const isStateExam = trackRules(study.catalog, study.profile.track).stateExams?.some((exam) => exam.module === code);
  const examsIn = isStateExam ? undefined : planElsewhere(study.catalog).exams?.name;
  const mayBeDated = mayHaveExamDate(module.assessment);
  const examinable = hasExam(study.catalog, module) && (examsIn === undefined || mayBeDated);
  const exam = examinable ? examOf(study, today, code) : null;
  // As Prüfungen decides who stands under "Termin folgt" (`ExamOverview.dateToFollow`).
  const examExpected = examinable && mayBeDated;
  const alma = exam ? carriedState(exam.event) : almaModuleState(code, enrollments, study.catalog, today);
  const headline = moduleHeadline(state, exam, examExpected, running);
  const week = documents.coursePages.some(
    (page) => page.folderId === moduleFolderId(code) && weekDigest(page, today).length > 0,
  );
  const coursesBlock = trackRules(study.catalog, study.profile.track).blocks.find(
    ({ pool }) => pool.kind === "own" && pool.module === code,
  );
  const overview = (
    <View style={{ gap: area }}>
      {agenda.length || week ? (
        <ModuleNext
          agenda={agenda}
          today={today}
          minute={now.minute}
          folders={folders}
          week={week ? <ModuleWeekPlan code={code} /> : null}
        />
      ) : null}
      {coursesBlock ? (
        <View style={{ gap: stack }}>
          <OwnCourses block={coursesBlock} />
        </View>
      ) : null}
      <ModuleInfoRow code={code} />
    </View>
  );
  const files = (
    <ModuleFiles
      code={code}
      running={running}
      today={today}
      head={sideBySide}
      selection={selection}
      ownRound={ownRound}
      tree={tree}
    />
  );

  return (
    <View style={{ gap }}>
      <ModuleStanding
        code={code}
        state={state}
        headline={headline}
        refused={alma?.kind === "status" ? alma.text : null}
        exam={exam}
        examExpected={examExpected}
        examsIn={examsIn}
        today={today}
        scale={moduleScale(study.catalog, code)}
        gradeLacks={state?.status === "passed" && module.graded && state.grade === undefined}
      />
      {/* A hairline across the page closes where the module stands, the first level, before the parts begin. */}
      <View style={[styles.rule, { backgroundColor: colors.border }]} />
      {sideBySide ? (
        <ModuleColumns files={files} overview={overview} gap={gap} />
      ) : (
        <ModuleParts
          overview={overview}
          files={files}
          code={code}
          empty={nothingFromIlias(contents, hasCoursePage)}
          news={contents ? newCount(contents.folder) : 0}
          selecting={selection?.selecting ?? false}
          release={release}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  rule: { height: StyleSheet.hairlineWidth },
});
