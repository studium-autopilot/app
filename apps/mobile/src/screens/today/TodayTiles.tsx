import {
  daysBetween,
  isOtherProgramme,
  type DashboardTiles,
  type IsoDate,
  type WeekPosition,
  unitOf,
} from "@studium-autopilot/core";
import { router } from "expo-router";
import { shallowEqual, useSnapshotSelector } from "../../state/store";
import { openPage } from "../../runtime/navigation";
import {
  count,
  dateRange,
  distance,
  endsSoon,
  joinParts,
  deadlinesLine,
  shortDate,
  Tile,
  TileGrid,
  useLayout,
  unitName,
} from "../../ui";
import { cardsTile } from "../learning/todayModel";
import { examTileSub, nextExamLabel, oralWeeksFirst } from "./examTile";
import { asksForStand } from "../learning/planSetupModel";
import { learnTile, noDeadline, noExam } from "./emptyTiles";
import { standingTile } from "./gradeTile";
import { planElsewhere } from "../model/planElsewhere";
import { useMissingData } from "./useDataState";
import { useNoExamReason } from "./useNoExamReason";
import { breakName } from "../model/calendarNames";
import { deadlineWhen, eventHref, eventTitle, examSittingLabel, weeksText } from "../model/events";
import { useOpenExam } from "../dates/useOpenExam";
import { examLabel } from "../model/moduleNames";

/** The semester tile's value and sub-line; the semester strip's header says the same where the strip replaces the tile. */
export function semesterValue(position: WeekPosition, today: IsoDate): { value: string; sub: string } {
  switch (position.kind) {
    case "lectures":
      return {
        value: `Woche ${position.week} / ${position.total}`,
        sub: `noch ${count(Math.max(0, daysBetween(today, position.semester.lectureEnd)), "Tag", "Tage")} Vorlesungen`,
      };
    case "break":
      return {
        value: breakName(position.break) ?? "vorlesungsfrei",
        sub: `bis ${shortDate(position.break.end, today)}`,
      };
    case "examPeriod":
      return { value: "Prüfungsphase", sub: dateRange(position.period.start, position.period.end, today) };
    case "beforeLectures":
      return {
        value: `Vorlesungen ab ${shortDate(position.semester.lectureStart, today)}`,
        sub: distance(position.semester.lectureStart, today),
      };
    case "lectureFree":
      return { value: "vorlesungsfrei", sub: `bis ${shortDate(position.semester.end, today)}` };
  }
}

/**
 * Heute's tiles; only "Nächste Frist" is tinted, it is what waits for the student. Without `semester` the semester tile stays
 * away: in iPad landscape the semester strip says it. The tiles of a row are equally tall (Philip, 23.12.; each as tall as its
 * text, the row ended in steps). For a programme the app doesn't have yet the exam, ECTS and grade
 * tiles stay away (only its regulations fill them), and Karteikarten counts the cards due in place of Lernen.
 */
export function TodayTiles({
  tiles,
  today,
  columns,
  weights,
  semester = true,
}: {
  tiles: DashboardTiles;
  today: IsoDate;
  columns?: number;
  weights?: readonly number[];
  semester?: boolean;
}) {
  const { learning, plan, study } = useSnapshotSelector(
    (s) => ({ learning: s.learning, plan: s.plan, study: s.study }),
    shallowEqual,
  );
  const openExam = useOpenExam();
  const examless = noExam(missing, useNoExamReason(today), planElsewhere(study.catalog).exams?.name);
  const { regular } = useLayout();
  const deadline = tiles.nextDeadline;
  const exam = tiles.nextExams[0];
  const weeks = oralWeeksFirst(study, exam, today);
  const next = weeks ?? exam?.event;
  const phase = semesterValue(tiles.week, today);
  const studySemester = tiles.studySemester;
  const missing = useMissingData();
  const none = noDeadline(missing);
  const learn = learnTile(
    plan,
    learning.due.new + learning.due.review + learning.due.learning,
    missing,
    asksForStand(plan, missing.central),
  );
  const overall = standingTile(study, tiles.grade, tiles.targetGrade, today);
  const grid = columns ?? (regular ? 3 : 2);
  const deadlineTile = (
    <Tile
      label="Nächste Frist"
      category="deadline"
      highlight={deadline && endsSoon(deadline.keyDate, today) ? "warn" : undefined}
      value={deadline ? eventTitle(deadline.event) : none.value}
      valueSmall
      sub={deadline ? deadlineWhen(deadline, today) : none.sub}
      onPress={deadline ? () => router.push(eventHref(deadline.event.id)) : undefined}
    />
  );
  const semesterTile = semester ? (
    <Tile
      label={joinParts("Semester", studySemester ? `${studySemester}. FS` : null)}
      category="teaching"
      value={phase.value}
      valueSmall={phase.value.length > 10}
      sub={phase.sub}
      bar={tiles.progress / 100}
    />
  ) : null;
  if (isOtherProgramme(study.profile)) {
    const cards = cardsTile(learning.due.new + learning.due.review + learning.due.learning);
    return (
      <TileGrid columns={grid} weights={weights}>
        {deadlineTile}
        {semesterTile}
        <Tile
          label="Karteikarten"
          category="learning"
          value={cards.value}
          valueSmall
          sub={cards.sub}
          onPress={() => openPage("/karteikarten")}
        />
      </TileGrid>
    );
  }
  return (
    <TileGrid columns={grid} weights={weights}>
      {deadlineTile}
      <Tile
        label={nextExamLabel(next)}
        category="exam"
        value={next ? shortDate(next.start, today) : examless.value}
        valueSmall={!next}
        sub={
          weeks
            ? joinParts(eventTitle(weeks), weeksText(weeks, today))
            : exam
              ? examTileSub(
                  exam,
                  exam.moduleCode ? examLabel(study.catalog, exam) : eventTitle(exam.event),
                  examSittingLabel(exam.event),
                  today,
                )
              : examless.sub
        }
        onPress={weeks ? () => openPage("/pruefungen") : exam ? () => openExam(exam.event.id) : undefined}
      />
      {semesterTile}
      <Tile
        label={unitName(unitOf(study.catalog))}
        value={`${tiles.ects.earned} / ${tiles.ects.total}`}
        bar={tiles.ects.earned / tiles.ects.total}
        // As on the iPhone: "Orientierungsprüfung bestanden" took two lines and made the row's tallest tile (review o3).
        sub={deadlinesLine(tiles.ects)}
        onPress={() => openPage("/studium")}
      />
      <Tile
        label={overall.label}
        value={overall.value}
        valueSmall={overall.words}
        sub={overall.sub}
        onPress={() => openPage("/studium")}
      />
      <Tile
        label="Lernen"
        category="learning"
        value={learn.value}
        valueSmall={learn.value.length > 10}
        sub={learn.sub}
        onPress={() => openPage("/lernplan")}
      />
    </TileGrid>
  );
}
