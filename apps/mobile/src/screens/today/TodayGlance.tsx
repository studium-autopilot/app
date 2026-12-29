import { isOtherProgramme, type DashboardTiles, type IsoDate } from "@studium-autopilot/core";
import { StyleSheet, View } from "react-native";
import { useSnapshotSelector } from "../../state/store";
import { HillCard } from "./hill/HillCard";
import { ChurchCard } from "./church/ChurchCard";
import { DeskCard } from "./desk/DeskCard";
import { PICTURE_HEIGHT, pictureWidth } from "./todayLayout";
import { SPACE, useLayout } from "../../ui";

/**
 * Heute's tiles on an iPhone, under the river: Lernen as a desk at the window (`DeskCard`) across the width, then ECTS as the Stiftskirche (`ChurchCard`) and the
 * Gesamtnote as a path up the Österberg (`HillCard`).
 */
export function TodayGlance({ tiles, today }: { tiles: DashboardTiles; today: IsoDate }) {
  const study = useSnapshotSelector((s) => s.study);
  const { width, margin, regular } = useLayout();
  const desk = <DeskCard first={{ width: width - 2 * margin, height: PICTURE_HEIGHT.desk }} />;
  // A programme the app doesn't have yet: no ECTS or grade (only its regulations fill them), and the desk has the cards.
  if (isOtherProgramme(study.profile)) return desk;
  const first = { width: pictureWidth({ width, margin, regular, landscape: false }), height: PICTURE_HEIGHT.phone };
  return (
    <View style={styles.glance}>
      {desk}
      <View style={styles.pair}>
        <ChurchCard ects={tiles.ects} today={today} first={first} />
        <HillCard grade={tiles.grade} target={tiles.targetGrade} today={today} first={first} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({ glance: { gap: SPACE.s }, pair: { flexDirection: "row", gap: SPACE.s } });
