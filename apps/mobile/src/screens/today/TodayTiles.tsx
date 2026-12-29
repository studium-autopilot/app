import { isOtherProgramme, type DashboardTiles } from "@studium-autopilot/core";
import { StyleSheet, View } from "react-native";
import { shallowEqual, useSnapshotSelector } from "../../state/store";
import { openPage } from "../../runtime/navigation";
import { orientationLine, SPACE, Tile, TileGrid } from "../../ui";
import { cardsTile } from "../learning/todayModel";
import { learnTile } from "./emptyTiles";
import { gradeTile } from "./gradeTile";
import { useMissingData } from "./useDataState";

/**
 * Heute's tiles beside or under the river, which says the deadline, the exam and the semester: Lernen, ECTS and the Gesamtnote,
 * side by side, or as a `column` as tall as the river: Lernen over the other two, as on an iPhone (`TodayGlance`). A programme the app doesn't have yet has no ECTS or grade (only its
 * regulations fill them), and Karteikarten counts the cards due in place of Lernen.
 */
export function TodayTiles({ tiles, column = false }: { tiles: DashboardTiles; column?: boolean }) {
  const { learning, plan, study } = useSnapshotSelector(
    (s) => ({ learning: s.learning, plan: s.plan, study: s.study }),
    shallowEqual,
  );
  const missing = useMissingData();
  const due = learning.due.new + learning.due.review + learning.due.learning;
  const orientation = tiles.ects.orientation;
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
        <Tile
          key="ects"
          label="ECTS"
          value={`${tiles.ects.earned} / ${tiles.ects.total}`}
          bar={tiles.ects.earned / tiles.ects.total}
          // As on the iPhone: "Orientierungsprüfung bestanden" took two lines and made the row's tallest tile (review o3).
          sub={!orientation ? undefined : orientationLine(orientation)}
          onPress={() => openPage("/studium")}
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
        {cells.length > 1 ? <View style={styles.row}>{cells.slice(1)}</View> : null}
      </View>
    );
  }
  return <TileGrid columns={shown.length}>{shown}</TileGrid>;
}

const styles = StyleSheet.create({
  column: { flex: 1, gap: SPACE.m },
  row: { flex: 1, flexDirection: "row", gap: SPACE.m },
  cell: { flex: 1, minWidth: 0 },
});
