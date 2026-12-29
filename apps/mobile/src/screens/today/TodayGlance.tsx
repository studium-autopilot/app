import { isOtherProgramme, type DashboardTiles } from "@studium-autopilot/core";
import { StyleSheet, View } from "react-native";
import { shallowEqual, useSnapshotSelector } from "../../state/store";
import { openPage } from "../../runtime/navigation";
import { cardsTile } from "../learning/todayModel";
import { learnTile } from "./emptyTiles";
import { gradeTile } from "./gradeTile";
import { learnTileText } from "./learnTileText";
import { MiniTile, TilePair } from "./MiniTile";
import { useMissingData } from "./useDataState";
import { orientationLine, SPACE } from "../../ui";

/**
 * Heute's tiles on an iPhone, under the river: Lernen across the width, then ECTS with the Orientierungsprüfung and the
 * Gesamtnote. Small capitals, the bar beside the label, values in the serif at section size (a number with its unit), words in
 * the dense rows' title at most two lines (each tile opens the whole).
 */
export function TodayGlance({ tiles }: { tiles: DashboardTiles }) {
  const study = useSnapshotSelector((s) => s.study);
  // A programme the app doesn't have yet: no ECTS or grade (only its regulations fill them), the cards in Lernen's place.
  if (isOtherProgramme(study.profile)) return <CardsTile />;
  const orientation = tiles.ects.orientation;
  const overall = gradeTile(tiles.grade, tiles.targetGrade, study.catalog.grades);
  return (
    <View style={styles.glance}>
      <LearnTile />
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
  const learn = learnTile(plan, learning.due.new + learning.due.review + learning.due.learning, missing);
  return (
    <MiniTile
      label="Lernen"
      category="learning"
      {...learnTileText(learn.value)}
      sub={learn.sub}
      onPress={() => openPage("/lernplan")}
    />
  );
}

const styles = StyleSheet.create({ glance: { gap: SPACE.s } });
