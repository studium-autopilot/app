import { isOtherProgramme, type DashboardTiles, type IsoDate } from "@studium-autopilot/core";
import { StyleSheet, View } from "react-native";
import { shallowEqual, useSnapshotSelector } from "../../state/store";
import { openPage } from "../../runtime/navigation";
import { SPACE, Tile, TileGrid, useLayout } from "../../ui";
import { cardsTile } from "../learning/todayModel";
import { ChurchCard } from "./church/ChurchCard";
import { learnTile } from "./emptyTiles";
import { gradeTile } from "./gradeTile";
import { CHURCH_HEIGHT, churchWidth } from "./todayLayout";
import { useMissingData } from "./useDataState";

/**
 * Heute's tiles beside or under the river, which says the deadline, the exam and the semester: Lernen, ECTS and the Gesamtnote,
 * side by side, or as a `column` as tall as the river: Lernen over the other two, as on an iPhone (`TodayGlance`). A programme
 * the app doesn't have yet has no ECTS or grade (only its regulations fill them), and Karteikarten counts the cards due in place
 * of Lernen.
 */
export function TodayTiles({
  tiles,
  today,
  column = false,
}: {
  tiles: DashboardTiles;
  today: IsoDate;
  column?: boolean;
}) {
  const { width, margin, regular } = useLayout();
  const { learning, plan, study } = useSnapshotSelector(
    (s) => ({ learning: s.learning, plan: s.plan, study: s.study }),
    shallowEqual,
  );
  const missing = useMissingData();
  const due = learning.due.new + learning.due.review + learning.due.learning;
  const overall = gradeTile(tiles.grade, tiles.targetGrade, study.catalog.grades);
  const learn = learnTile(plan, due, missing);
  const cards = cardsTile(due);
  const shown = isOtherProgramme(study.profile)
    ? [
        <Tile
          key="cards"
          label="Karteikarten"
          category="learning"
          value={cards.value}
          valueSmall
          sub={cards.sub}
          onPress={() => openPage("/karteikarten")}
        />,
      ]
    : [
        <Tile
          key="learn"
          label="Lernen"
          category="learning"
          value={learn.value}
          valueSmall={learn.value.length > 10}
          sub={learn.sub}
          onPress={() => openPage("/lernplan")}
        />,
        <ChurchCard
          key="ects"
          ects={tiles.ects}
          today={today}
          width={churchWidth({ width, margin, regular, landscape: column })}
          height={column ? CHURCH_HEIGHT.column : CHURCH_HEIGHT.upright}
        />,
        <Tile
          key="grade"
          label="Gesamtnote"
          value={overall.value}
          valueSmall={overall.words}
          sub={overall.sub}
          onPress={() => openPage("/studium")}
        />,
      ];
  if (column) {
    // A tile only grows: equal halves need a cell each.
    const cells = shown.map((tile) => (
      <View key={tile.key} style={styles.cell}>
        {tile}
      </View>
    ));
    return (
      <View style={styles.column}>
        <View style={styles.row}>{cells.slice(0, 1)}</View>
        {cells.length > 1 ? <View style={[styles.row, styles.pictures]}>{cells.slice(1)}</View> : null}
      </View>
    );
  }
  return <TileGrid columns={shown.length}>{shown}</TileGrid>;
}

const styles = StyleSheet.create({
  column: { flex: 1, gap: SPACE.m },
  row: { flex: 1, flexDirection: "row", gap: SPACE.m },
  // The church needs the height; Lernen says its two lines in less.
  pictures: { flex: 1.4 },
  cell: { flex: 1, minWidth: 0 },
});
