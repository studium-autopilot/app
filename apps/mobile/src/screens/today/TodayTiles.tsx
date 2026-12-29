import { isOtherProgramme, type DashboardTiles, type IsoDate } from "@studium-autopilot/core";
import { StyleSheet, View } from "react-native";
import { useSnapshotSelector } from "../../state/store";
import { SPACE, TileGrid, useLayout } from "../../ui";
import { ChurchCard } from "./church/ChurchCard";
import { DeskCard } from "./desk/DeskCard";
import { HillCard } from "./hill/HillCard";
import { PICTURE_HEIGHT, pictureWidth } from "./todayLayout";

/**
 * Heute's tiles beside or under the river, which says the deadline, the exam and the semester: Lernen, ECTS and the Gesamtnote,
 * side by side, or as a `column` as tall as the river: Lernen over the other two, as on an iPhone (`TodayGlance`). A programme
 * the app doesn't have yet has no ECTS or grade (only its regulations fill them), and the desk has only
 * the cards due.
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
  const study = useSnapshotSelector((s) => s.study);
  const first = {
    width: pictureWidth({ width, margin, regular, landscape: column }),
    height: column ? PICTURE_HEIGHT.column : PICTURE_HEIGHT.upright,
  };
  const other = isOtherProgramme(study.profile);
  const wide = other || column ? 2 * first.width + SPACE.m : first.width;
  const desk = <DeskCard key="learn" first={{ width: wide, height: column ? PICTURE_HEIGHT.desk : first.height }} />;
  const shown = other
    ? [desk]
    : [
        desk,
        <ChurchCard key="ects" ects={tiles.ects} today={today} first={first} />,
        <HillCard key="grade" grade={tiles.grade} target={tiles.targetGrade} today={today} first={first} />,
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
  // The church and the hill need more height than the desk.
  pictures: { flex: 1.4 },
  cell: { flex: 1, minWidth: 0 },
});
