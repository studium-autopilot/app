import {
  areasRelevant,
  isOtherProgramme,
  orientationKind,
  planCheck,
  studyProgress,
  trackRules,
} from "@studium-autopilot/core";
import { router } from "expo-router";
import { useCallback, useMemo } from "react";
import { Linking } from "react-native";
import { shallowEqual, useSnapshotSelector } from "../../state/store";
import { loginLock } from "../../runtime/loginLock";
import { DenseRow, milestoneLabel, ORIENTATION_LABEL, RowGroup, Screen } from "../../ui";
import { FolderEntryRow } from "../documents/EntryRows";
import { openFolder } from "../documents/openFolder";
import { folderTitle, otherIliasCourses } from "../documents/folderText";
import { useNow } from "../model/useNow";
import { useRefresh } from "../model/useRefresh";
import { VpnNotice } from "../shared/VpnNotice";
import { AreasCard } from "./AreasCard";
import { GradeCard } from "./GradeCard";
import { OtherProgrammeStudy } from "./OtherProgrammeStudy";
import { OwnCourses } from "./OwnCourses";
import { PartsList } from "./PartsList";
import { journeyView, type MilestoneName } from "./journeyModel";
import { ModuleRow } from "./ModuleRow";
import { SemesterModules } from "./SemesterModules";
import { StateExams } from "./StateExams";
import { StudySummary } from "./StudySummary";
import { StudyTimeline } from "./StudyTimeline";
import { officialSources } from "./officialSources";
import { homeSemester, moduleItems, semesterGroups } from "./studyModel";

/**
 * Studium answers "How am I doing?" first (`StudySummary`: Gesamtnote, ECTS, Orientierungsprüfung, forecast; Philip, 23.12.),
 * in a Staatsexamen with state exams on the way then each exam with what it asks for (`StateExams`), then lists the running semester's modules and those without a semester, then the Studienverlauf (`StudyTimeline`: semesters
 * as stations on a winding path, today, milestones and the degree; the semester columns and the Musterstudienplan one tap away;
 * the modules of another semester tapped), what makes up the grade with the Zielnote, the Teile of the regulations as bars that open their modules, the areas (Schwerpunkte), courses of blocks without a module of their own and
 * "Weitere Kurse und Gruppen in ILIAS" for those no module of the list stands for, at the end the programme's official documents
 * (Prüfungsordnung, Modulhandbuch, Studienpläne; Safari). A page for planning (Philip, 05.12.): no row says what is new in ILIAS
 * (`moduleRowParts`, `FolderEntryRow`'s `news`); Heute, Unterlagen and each module's page do. The magnifier in
 * the head ("Suchen") opens the search, a page of its own (`StudySearchScreen`; Philip, 12.11.: the full-width field over the
 * Studienverlauf had to go). Pulling refreshes the Unterlagen. One column on every device; a module opens its page. For a
 * programme the app doesn't have yet, only the ILIAS courses (`OtherProgrammeStudy`).
 */
export function StudyScreen() {
  const study = useSnapshotSelector((s) => s.study);
  return isOtherProgramme(study.profile) ? <OtherProgrammeStudy /> : <ProgrammeStudy />;
}

/** Studium of a programme the app has, as above. */
function ProgrammeStudy() {
  const { study, documents, uniLogin } = useSnapshotSelector(
    (s) => ({ study: s.study, documents: s.documents, uniLogin: s.connections.uniLogin }),
    shallowEqual,
  );
  const pull = useRefresh("documents", true);
  const { today } = useNow();
  const progress = useMemo(() => studyProgress(study, today), [study, today]);
  const timeline = progress.timeline;
  const items = useMemo(() => moduleItems(study, timeline), [study, timeline]);
  const withDocuments = loginLock(uniLogin) !== "none";
  // Courses and groups in ILIAS whose module isn't in the list (none matched, or one the student's track doesn't plan): only here.
  const otherCourses = useMemo(
    () => otherIliasCourses(documents.modules, new Set(items.map((item) => item.module.code))),
    [documents.modules, items],
  );
  const plan = useMemo(() => planCheck(study.catalog, study.modules, study.courses, study.profile.track), [study]);
  const ects = progress.ects;
  const planned = Math.min(
    ects.total,
    Math.max(
      ects.earned,
      plan.blocks.reduce((total, block) => total + block.ects, 0),
    ),
  );
  const showAreas = areasRelevant(
    study.catalog,
    study.modules,
    study.profile.track,
    timeline.current.studySemester,
    timeline.beforeStart,
  );
  // Blocks of courses the student enters with no module standing for them (languages, credits from abroad); SQ courses sit on SQ100.
  const courseBlocks = trackRules(study.catalog, study.profile.track).blocks.filter(
    ({ pool }) => pool.kind === "own" && pool.module === undefined,
  );
  const sources = useMemo(() => officialSources(study.catalog), [study.catalog]);
  // A part's own milestone (each part's Orientierungsprüfung) carries the part's name: "Orientierungsprüfung Englisch".
  const milestoneName = useCallback<MilestoneName>(
    (kind, part, index) => {
      const own =
        kind === "orientation" && part !== undefined
          ? trackRules(study.catalog, study.profile.track).parts?.[part]?.orientation
          : undefined;
      const label = own
        ? ORIENTATION_LABEL[orientationKind(own)].name
        : milestoneLabel(study.catalog, study.profile.track, kind, index);
      const name = part === undefined ? undefined : study.catalog.composition?.parts[part]?.name;
      return name ? `${label} ${name}` : label;
    },
    [study.catalog, study.profile.track],
  );
  const view = useMemo(
    () => journeyView(study, progress, today, milestoneName),
    [study, progress, today, milestoneName],
  );
  const groups = useMemo(() => semesterGroups(study, progress, items), [study, progress, items]);
  const home = homeSemester(progress);
  const unplaced = groups.find((group) => group.semester === null);
  // One column on every device (Philip, 11.11.: no split on the iPad): a module opens its page.
  const open = (code: string) => router.push({ pathname: "/studium/[code]", params: { code } });

  const overview = (
    <>
      <StudySummary study={study} progress={progress} plannedEcts={planned} forecast={view.forecast} />
      {progress.stateExams.length ? (
        <StateExams study={study} exams={progress.stateExams} items={items} today={today} onOpen={open} />
      ) : null}
      {home ? (
        <SemesterModules
          study={study}
          semester={home}
          group={groups.find((group) => group.semester === home)}
          today={today}
          onOpen={open}
        />
      ) : null}
      {unplaced ? (
        <RowGroup label="Ohne Semester">
          {unplaced.items.map((item) => (
            <ModuleRow key={item.module.code} item={item} onPress={() => open(item.module.code)} />
          ))}
        </RowGroup>
      ) : null}
      <StudyTimeline
        study={study}
        progress={progress}
        view={view}
        home={home}
        groups={groups}
        today={today}
        milestoneName={milestoneName}
        onOpen={open}
      />
      <GradeCard study={study} />
      <PartsList study={study} ects={ects} plan={plan} items={items} onOpen={open} />
      {showAreas ? <AreasCard study={study} onOpen={open} /> : null}
      {courseBlocks.map((block) => (
        <OwnCourses key={block.id} block={block} />
      ))}
      {withDocuments && otherCourses.length ? (
        <RowGroup label="Weitere Kurse und Gruppen in ILIAS">
          {otherCourses.map((folder) => (
            <FolderEntryRow
              key={folder.id}
              folder={folder}
              today={today}
              title={folderTitle(folder)}
              news={false}
              onPress={() => (folder.moduleCode ? open(folder.moduleCode) : openFolder(folder))}
            />
          ))}
        </RowGroup>
      ) : null}
      {sources.length ? (
        <RowGroup label="Offizielle Dokumente">
          {sources.map((source) => (
            <DenseRow
              key={`${source.title}|${source.url}`}
              title={source.title}
              end={{ kind: "safari" }}
              onPress={() => void Linking.openURL(source.url)}
            />
          ))}
        </RowGroup>
      ) : null}
    </>
  );

  return (
    <Screen
      keyboard
      {...pull}
      head={{
        title: "Studium",
        actions: [{ icon: "magnifyingglass", label: "Suchen", onPress: () => router.push("/studium/suche") }],
      }}
    >
      <VpnNotice />
      {overview}
    </Screen>
  );
}
