import {
  daysBetween,
  isOtherProgramme,
  type DashboardTiles,
  type IsoDate,
  type WeekPosition,
} from "@studium-autopilot/core";
import { router } from "expo-router";
import { shallowEqual, useSnapshotSelector } from "../../state/store";
import { openPage } from "../../runtime/navigation";
import {
  count,
  dateRange,
  dateWithDistance,
  distance,
  endsSoon,
  joinParts,
  orientationLine,
  shortDate,
  Tile,
  TileGrid,
  time,
  useLayout,
} from "../../ui";
import { cardsTile, learningTile } from "../learning/todayModel";
import { examTileSub } from "./examTile";
import { gradeTile } from "./gradeTile";
import { breakName } from "../model/calendarNames";
import { eventHref, eventTitle, examSittingLabel } from "../model/events";
import { useOpenExam } from "../dates/useOpenExam";
import { moduleLabel } from "../model/modules";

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
 * away: in iPad landscape the semester strip says it. Each tile is as tall as what it says: stretched to the row, the deadline's
 * stood 40 % empty beside the exam's two lines (review o3). For a programme the app doesn't have yet the exam, ECTS and grade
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
  const { regular } = useLayout();
  const deadline = tiles.nextDeadline;
  const exam = tiles.nextExams[0];
  const phase = semesterValue(tiles.week, today);
  const studySemester = tiles.studySemester;
  const learn = learningTile(plan, learning.due.new + learning.due.review + learning.due.learning);
  const orientation = tiles.ects.orientation;
  const overall = gradeTile(tiles.grade, tiles.targetGrade, study.catalog.grades);
  const grid = columns ?? (regular ? 3 : 2);
  const deadlineTile = (
    <Tile
      label="Nächste Frist"
      category="deadline"
      highlight={deadline && endsSoon(deadline.running ? deadline.end : deadline.keyDate, today) ? "warn" : undefined}
      value={deadline ? eventTitle(deadline.event) : "keine"}
      valueSmall
      sub={
        deadline
          ? deadline.running
            ? joinParts(
                "läuft",
                `bis ${shortDate(deadline.end, today)}${deadline.keyMinute !== undefined ? `, ${time(deadline.keyMinute)}` : ""}`,
              )
            : joinParts(
                dateWithDistance(deadline.keyDate, today),
                deadline.keyMinute !== undefined && time(deadline.keyMinute),
              )
          : "in den nächsten Wochen"
      }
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
      <TileGrid columns={grid} weights={weights} fit>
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
    <TileGrid columns={grid} weights={weights} fit>
      {deadlineTile}
      <Tile
        label="Nächste Prüfung"
        category="exam"
        value={exam ? shortDate(exam.date, today) : "Termin folgt"}
        valueSmall={!exam}
        sub={
          exam
            ? examTileSub(
                exam,
                exam.moduleCode ? moduleLabel(study.catalog, exam.moduleCode) : eventTitle(exam.event),
                examSittingLabel(exam.event),
                today,
              )
            : undefined
        }
        onPress={exam ? () => openExam(exam.event.id) : undefined}
      />
      {semesterTile}
      <Tile
        label="ECTS"
        value={`${tiles.ects.earned} / ${tiles.ects.total}`}
        bar={tiles.ects.earned / tiles.ects.total}
        // As on the iPhone: "Orientierungsprüfung bestanden" took two lines and made the row's tallest tile (review o3).
        sub={!orientation ? undefined : orientationLine(orientation)}
        onPress={() => openPage("/studium")}
      />
      <Tile
        label="Gesamtnote"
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
