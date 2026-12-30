import { StyleSheet, View } from "react-native";
import type { DatesView } from "../../state/store";
import { Button, Segmented, SPACE, Txt } from "../../ui";
import { ScaleSwitch, Steps } from "./CalendarHead";
import { newDateOn } from "./openItem";
import type { CalendarPage } from "./useCalendarPage";

/**
 * An iPad's one line over the calendar, in place of the page's title, which the sidebar names already: what is in sight, the way
 * through time, and what is shown at which zoom.
 */
export function CalendarToolbar({
  page,
  view,
  onView,
  topicsOff,
  onTopics,
}: {
  page: CalendarPage;
  view: DatesView;
  onView: (view: DatesView) => void;
  topicsOff: number;
  onTopics: () => void;
}) {
  return (
    <View style={styles.bar}>
      <View style={styles.name} accessibilityRole="header" accessibilityLabel={`Termine, ${page.title(true)}`}>
        <Txt variant="metric" numberOfLines={1}>
          {page.title(true)}
        </Txt>
        <Txt variant="meta" tone="muted" numberOfLines={1}>
          {page.place}
        </Txt>
      </View>
      <View style={styles.group}>
        <Steps scale={page.scale} onStep={page.step} />
        <Button
          label="Heute"
          small
          onPress={page.toToday}
          disabled={!page.away}
          style={styles.middle}
          accessibilityLabel="Zu heute"
        />
      </View>
      <View style={styles.grow} />
      <View style={styles.group}>
        <Segmented<DatesView>
          small
          options={[
            { key: "required", label: "Pflicht" },
            { key: "all", label: "Alles" },
          ]}
          value={view}
          onChange={onView}
        />
        <Button
          label={topicsOff ? `Themen (${topicsOff} aus)` : "Themen"}
          accessibilityLabel={topicsOff ? `Themen und Gruppen, ${topicsOff} aus` : "Themen und Gruppen"}
          icon="slider.horizontal.3"
          variant="quiet"
          small
          style={styles.middle}
          onPress={onTopics}
        />
        <ScaleSwitch scale={page.scale} onScale={page.zoom} />
        <Button
          label="Neu"
          icon="plus"
          small
          style={styles.middle}
          onPress={() => newDateOn(page.selected)}
          accessibilityLabel="Neuer Termin"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: SPACE.l, rowGap: SPACE.s },
  name: { flexShrink: 1, minWidth: 190 },
  group: {
    flexDirection: "row",
    flexWrap: "wrap",
    flexShrink: 0,
    maxWidth: "100%",
    alignItems: "center",
    gap: SPACE.s,
  },
  middle: { alignSelf: "center" },
  grow: { flexGrow: 1 },
});
