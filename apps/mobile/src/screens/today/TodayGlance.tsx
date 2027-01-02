import { isOtherProgramme, unitOf, type DashboardTiles, type IsoDate } from "@studium-autopilot/core";
import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { shallowEqual, useSnapshotSelector } from "../../state/store";
import { openPage } from "../../runtime/navigation";
import { cardsTile } from "../learning/todayModel";
import { asksForStand } from "../learning/planSetupModel";
import { learnTile, noDeadline, noExam } from "./emptyTiles";
import { examTileTime, nextExamLabel, oralWeeksFirst } from "./examTile";
import { standingTile } from "./gradeTile";
import { learnTileText } from "./learnTileText";
import { MiniTile, TilePair } from "./MiniTile";
import { planElsewhere } from "../model/planElsewhere";
import { useMissingData } from "./useDataState";
import { useNoExamReason } from "./useNoExamReason";
import { deadlineWhen, eventHref, eventTitle, weeksText } from "../model/events";
import { useOpenExam } from "../dates/useOpenExam";
import { distance, endsSoon, guessWord, deadlinesLine, joinParts, shortDate, SPACE, unitName } from "../../ui";

/**
 * Heute on an iPhone, at a glance, at Obsidian's density (Philip, 11.11., his iPhone's Obsidian dashboard beside the app: "Bei
 * Obsidian bekomme ich auf einer Seite alle wichtigen Infos"): the next deadline across the width, then two tiles a row, the
 * next exam and Lernen, ECTS with the Orientierungsprüfung and the Gesamtnote. The semester is in the title line and the
 * strip. Small capitals, the bar beside the label, values in the serif at section size (a number with its unit, on two lines
 * where it must: "2 Std. / 35 Min."), words in the dense rows' title at most two lines (each tile opens the whole).
 */
export function TodayGlance({ tiles, today }: { tiles: DashboardTiles; today: IsoDate }) {
  const study = useSnapshotSelector((s) => s.study);
  const openExam = useOpenExam();
  const other = isOtherProgramme(study.profile);
  const deadline = tiles.nextDeadline;
  const exam = tiles.nextExams[0];
  const weeks = oralWeeksFirst(study, exam, today);
  const next = weeks ?? exam?.event;
  const overall = standingTile(study, tiles.grade, tiles.targetGrade, today);
  const missing = useMissingData();
  const none = noDeadline(missing);
  const examless = noExam(missing, useNoExamReason(today), planElsewhere(study.catalog).exams?.name);
  const soon = deadline ? endsSoon(deadline.keyDate, today) : false;
  const deadlineTile = (
    <MiniTile
      label="Nächste Frist"
      category="deadline"
      warn={soon}
      onPress={deadline ? () => router.push(eventHref(deadline.event.id)) : undefined}
      title={deadline ? eventTitle(deadline.event) : none.value}
      sub={deadline ? deadlineWhen(deadline, today) : none.sub}
    />
  );
  // A programme the app doesn't have yet: no exam, ECTS or grade (only its regulations fill them), the cards in Lernen's place.
  if (other) {
    return (
      <View style={styles.glance}>
        {deadlineTile}
        <CardsTile />
      </View>
    );
  }
  return (
    <View style={styles.glance}>
      {deadlineTile}
      <TilePair>
        <MiniTile
          label={nextExamLabel(next)}
          half
          category="exam"
          onPress={exam && !weeks ? () => openExam(exam.event.id) : () => openPage("/pruefungen")}
          title={next ? eventTitle(next) : examless.value}
          sub={
            weeks
              ? joinParts(weeks.start > today ? shortDate(weeks.start, today) : null, weeksText(weeks, today))
              : exam
                ? joinParts(
                    shortDate(exam.date, today),
                    distance(exam.date, today),
                    examTileTime(exam, today),
                    guessWord(exam),
                  )
                : examless.sub
          }
        />
        <LearnTile />
      </TilePair>
      <TilePair>
        <MiniTile
          label={unitName(unitOf(study.catalog))}
          half
          bar={tiles.ects.earned / tiles.ects.total}
          value={String(tiles.ects.earned)}
          unit={`/ ${tiles.ects.total}`}
          // "Orientierungsprüfung 0 / 24" took two lines of a half tile.
          sub={deadlinesLine(tiles.ects)}
          onPress={() => openPage("/studium")}
        />
        <MiniTile
          label={overall.label}
          half
          title={overall.words ? overall.value : undefined}
          value={overall.words ? undefined : overall.value}
          sub={overall.sub}
          onPress={() => openPage("/studium")}
        />
      </TilePair>
    </View>
  );
}

/** The cards due across the width (`cardsTile`), opening Karteikarten: Lernen's place where the Lernplan stays away. */
function CardsTile() {
  const learning = useSnapshotSelector((s) => s.learning);
  const cards = cardsTile(learning.due.new + learning.due.review + learning.due.learning);
  return (
    <MiniTile
      label="Karteikarten"
      category="learning"
      title={cards.value}
      sub={cards.sub}
      onPress={() => openPage("/karteikarten")}
    />
  );
}

/** What the Lernplan says for today (chunk 20's `learningTile`), opening the Lernplan: a value or a title (`learnTileText`). */
function LearnTile() {
  const { learning, plan } = useSnapshotSelector((s) => ({ learning: s.learning, plan: s.plan }), shallowEqual);
  const missing = useMissingData();
  const learn = learnTile(
    plan,
    learning.due.new + learning.due.review + learning.due.learning,
    missing,
    asksForStand(plan, missing.central),
  );
  return (
    <MiniTile
      label="Lernen"
      category="learning"
      half
      {...learnTileText(learn.value)}
      sub={learn.sub}
      onPress={() => openPage("/lernplan")}
    />
  );
}

const styles = StyleSheet.create({ glance: { gap: SPACE.s } });
