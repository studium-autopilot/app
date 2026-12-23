import { StyleSheet, View } from "react-native";
import type { DatesView } from "../../state/store";
import { Button, count, Segmented, SPACE, Txt, useLayout } from "../../ui";

/**
 * Over the month, for the month and every list: "Pflicht | Alles" (Philip, 23.12.), and beside it "Themen", the sheet with the
 * topics and groups the filter symbol opened. On Pflicht a line says how many optional dates are hidden (`hidden`).
 */
export function DatesSwitch({
  view,
  onChange,
  hidden,
  topicsOff,
  onTopics,
}: {
  view: DatesView;
  onChange: (view: DatesView) => void;
  hidden: number;
  /** Topics the student switched off, whose dates neither side shows. */
  topicsOff: number;
  onTopics: () => void;
}) {
  const { pad } = useLayout();
  return (
    <View style={styles.wrap}>
      <View style={styles.line}>
        <View style={styles.switch}>
          <Segmented<DatesView>
            options={[
              { key: "required", label: "Pflicht" },
              { key: "all", label: "Alles" },
            ]}
            value={view}
            onChange={onChange}
          />
        </View>
        <Button
          label={topicsOff ? `Themen (${topicsOff} aus)` : "Themen"}
          accessibilityLabel={topicsOff ? `Themen und Gruppen, ${topicsOff} aus` : "Themen und Gruppen"}
          icon="slider.horizontal.3"
          variant="quiet"
          flush="trailing"
          style={styles.topics}
          small
          onPress={onTopics}
        />
      </View>
      {view === "required" && hidden ? (
        <Txt variant="meta" tone="muted" style={{ paddingHorizontal: pad }}>
          {`${count(hidden, "freiwilliger Termin", "freiwillige Termine")} ausgeblendet`}
        </Txt>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: SPACE.xs },
  line: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: SPACE.s },
  switch: { flexGrow: 1, flexShrink: 1, maxWidth: 280 },
  topics: { alignSelf: "center" },
});
