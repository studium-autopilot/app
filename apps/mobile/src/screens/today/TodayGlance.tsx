import { isOtherProgramme, type DashboardTiles, type IsoDate } from "@studium-autopilot/core";
import { StyleSheet, View } from "react-native";
import { shallowEqual, useSnapshotSelector } from "../../state/store";
import { openPage } from "../../runtime/navigation";
import { cardsTile } from "../learning/todayModel";
import { learnTile } from "./emptyTiles";
import { gradeTile } from "./gradeTile";
import { learnTileText } from "./learnTileText";
import { MiniTile, TilePair } from "./MiniTile";
import { useMissingData } from "./useDataState";
import { ChurchCard } from "./church/ChurchCard";
import { CHURCH_HEIGHT, churchWidth } from "./todayLayout";
import { SPACE, useLayout } from "../../ui";

/**
 * Heute's tiles on an iPhone, under the river: Lernen across the width, then ECTS as the Stiftskirche (`ChurchCard`) and the
 * Gesamtnote. Small capitals, values in the serif at section size (a number with its unit), words in
 * the dense rows' title at most two lines (each tile opens the whole).
 */
export function TodayGlance({ tiles, today }: { tiles: DashboardTiles; today: IsoDate }) {
  const study = useSnapshotSelector((s) => s.study);
  const { width, margin, regular } = useLayout();
  // A programme the app doesn't have yet: no ECTS or grade (only its regulations fill them), the cards in Lernen's place.
  if (isOtherProgramme(study.profile)) return <CardsTile />;
  const overall = gradeTile(tiles.grade, tiles.targetGrade, study.catalog.grades);
  return (
    <View style={styles.glance}>
      <LearnTile />
      <TilePair>
        <ChurchCard
          ects={tiles.ects}
          today={today}
          width={churchWidth({ width, margin, regular, landscape: false })}
          height={CHURCH_HEIGHT.phone}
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
