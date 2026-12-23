import { isOtherProgramme, type DashboardTiles, type IsoDate } from "@studium-autopilot/core";
import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { shallowEqual, useSnapshotSelector } from "../../state/store";
import { openPage } from "../../runtime/navigation";
import { cardsTile } from "../learning/todayModel";
import { learnTile, noDeadline, noExam } from "./emptyTiles";
import { examTileTime } from "./examTile";
import { gradeTile } from "./gradeTile";
import { learnTileText } from "./learnTileText";
import { MiniTile, TilePair } from "./MiniTile";
import { useMissingData } from "./useDataState";
import { deadlineWhen, eventHref, eventTitle } from "../model/events";
import { useOpenExam } from "../dates/useOpenExam";
import { distance, endsSoon, guessWord, joinParts, orientationLine, shortDate, SPACE } from "../../ui";

/**
 * Heute on an iPhone, what waits for the student under "Als Nächstes" and the changes, at Obsidian's density (Philip, 11.11.:
 * "Bei Obsidian bekomme ich auf einer Seite alle wichtigen Infos"): the next deadline across the width, then the next exam and
 * Lernen. Small capitals, the bar beside the label, values in the serif at section size (a number with its unit, on two lines
 * where it must: "2 Std. / 35 Min."), words in the dense rows' title at most two lines (each tile opens the whole).
 */
export function TodayGlance({ tiles, today }: { tiles: DashboardTiles; today: IsoDate }) {
  const study = useSnapshotSelector((s) => s.study);
  const openExam = useOpenExam();
  const other = isOtherProgramme(study.profile);
  const deadline = tiles.nextDeadline;
  const exam = tiles.nextExams[0];
  const missing = useMissingData();
  const none = noDeadline(missing);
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
          label="Nächste Prüfung"
          half
          category="exam"
          onPress={exam ? () => openExam(exam.event.id) : () => openPage("/pruefungen")}
          title={exam ? eventTitle(exam.event) : noExam(missing)}
          sub={
            exam
              ? joinParts(
                  shortDate(exam.date, today),
                  distance(exam.date, today),
                  examTileTime(exam, today),
                  guessWord(exam),
                )
              : undefined
          }
        />
        <LearnTile />
      </TilePair>
    </View>
  );
}

/** Where the studies stand, ECTS and Gesamtnote: they change twice a semester, so on an iPhone they close the page (Philip, 23.12.). */
export function TodayStanding({ tiles }: { tiles: DashboardTiles }) {
  const study = useSnapshotSelector((s) => s.study);
  if (isOtherProgramme(study.profile)) return null;
  const orientation = tiles.ects.orientation;
  const overall = gradeTile(tiles.grade, tiles.targetGrade, study.catalog.grades);
  return (
    <TilePair>
      <MiniTile
        label="ECTS"
        half
        bar={tiles.ects.earned / tiles.ects.total}
        value={String(tiles.ects.earned)}
        unit={`/ ${tiles.ects.total}`}
        // "Orientierungsprüfung 0 / 24" took two lines of a half tile.
        sub={!orientation ? undefined : orientationLine(orientation)}
        onPress={() => openPage("/studium")}
      />
      <MiniTile
        label="Gesamtnote"
        half
        title={overall.words ? overall.value : undefined}
        value={overall.words ? undefined : overall.value}
        sub={overall.sub}
        onPress={() => openPage("/studium")}
      />
    </TilePair>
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
  const learn = learnTile(plan, learning.due.new + learning.due.review + learning.due.learning, missing);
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
