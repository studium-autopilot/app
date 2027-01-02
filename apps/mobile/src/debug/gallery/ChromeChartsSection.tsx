import { useState } from "react";
import { StyleSheet, View } from "react-native";
import {
  AreaHead,
  Button,
  Card,
  CellStrip,
  count,
  DayBars,
  grade,
  GradeScale,
  moduleColour,
  Pager,
  Poster,
  ProgressBar,
  RADIUS,
  RangeBar,
  RingGauge,
  SegmentBar,
  Sheet,
  SheetBar,
  showActionSheet,
  showPrompt,
  SlotMeter,
  SPACE,
  StyleLegend,
  TextField,
  Txt,
  useTheme,
  useToast,
  WeekBox,
} from "../../ui";

const DAY_VALUES = [12, 8, 15, 4, 0, 9, 6];
const DAY_LABELS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const STYLE_ENTRIES = [
  { style: "filled" as const, label: "Vorlesung" },
  { style: "outlined" as const, label: "Übung" },
  { style: "online" as const, label: "Online" },
];

export function ChromeChartsSection() {
  const theme = useTheme();
  const { colors, look } = theme;
  const toast = useToast();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [page, setPage] = useState(0);
  const [pagerWidth, setPagerWidth] = useState(0);
  const [sheetNote, setSheetNote] = useState("Beispieltext im Sheet");
  const [lastAction, setLastAction] = useState("Keine Aktion ausgelöst.");

  const openActionSheet = () => {
    showActionSheet(
      {
        title: "Beispiel-Auswahl",
        options: ["Öffnen", "Löschen", "Abbrechen"],
        destructiveButtonIndex: 1,
        cancelButtonIndex: 2,
      },
      (index) => {
        if (index === 0) setLastAction("Auswahl: Öffnen");
        else if (index === 1) setLastAction("Auswahl: Löschen");
      },
    );
  };

  const openPrompt = () => {
    showPrompt(
      "Stapel umbenennen",
      "Neuer Name für den Stapel.",
      [
        { text: "Abbrechen", style: "cancel" },
        { text: "Sichern", onPress: (value) => setLastAction(`Eingabe: ${value ?? ""}`) },
      ],
      "plain-text",
      "Mikro II",
    );
  };

  const triggerToast = () => {
    setLastAction("Toast gezeigt");
    toast({
      text: "Änderung gespeichert.",
      action: { label: "Rückgängig", onPress: () => setLastAction("Toast rückgängig") },
    });
  };

  return (
    <View style={styles.section}>
      <AreaHead>Chrome & Diagramme</AreaHead>
      <Card label="Sheets, Dialoge & Toast">
        <View style={styles.wrap}>
          <Button label="Sheet öffnen" variant="main" onPress={() => setSheetOpen(true)} />
          <Button label="Toast zeigen" variant="normal" onPress={triggerToast} />
          <Button label="Auswahl-Dialog" variant="normal" onPress={openActionSheet} />
          <Button label="Eingabe-Dialog" variant="normal" onPress={openPrompt} />
        </View>
        <Txt variant="meta" tone="muted">
          {lastAction}
        </Txt>
      </Card>

      <Card flush>
        <SheetBar
          title="Beispiel-Leiste"
          closeLabel="Abbrechen"
          onClose={() => setLastAction("Leiste geschlossen")}
          action={{ label: "Sichern", onPress: () => setLastAction("Leiste gesichert") }}
        />
      </Card>

      <Card label="Fortschritt & Skalen">
        <ProgressBar share={0.62} />
        <RangeBar done={18} planned={27} min={15} max={30} scale={36} />
        <RangeBar done={33} planned={33} min={15} max={30} scale={36} warn />
        <View style={styles.gauges}>
          <RingGauge
            size={68}
            thickness={8}
            track={colors.track}
            background={colors.card}
            layers={[
              { share: 0.72, colour: theme.tint(colors.accentText, "chip", colors.card) },
              { share: 0.45, colour: colors.progress },
            ]}
          >
            <Txt variant="label" tabular>
              45 %
            </Txt>
          </RingGauge>
          <View style={styles.gaugeMeta}>
            <SlotMeter slots={["B110", "E101", "S110", null]} accessibilityLabel="3 von 4 Modulen bestanden" />
            <SegmentBar
              segments={[
                { value: 14, color: colors.good },
                { value: 6, color: colors.warnBar },
                { value: 4, color: colors.surface2, edge: colors.borderStrong },
              ]}
            />
            <CellStrip
              cells={[
                { key: "1", fill: colors.good },
                { key: "2", fill: colors.good },
                { key: "3", fill: colors.good, share: 0.5, rest: colors.surface2 },
                { key: "4", edge: colors.warn },
                { key: "5", fill: colors.surface2 },
              ]}
            />
          </View>
        </View>
        <GradeScale
          best={1}
          worst={4}
          ticks={[1, 2, 3, 4]}
          marks={[
            { value: 1.7, kind: "overall" },
            { value: 1.3, kind: "part" },
            { value: 2.3, kind: "part" },
            { value: 1.5, kind: "target" },
            { value: 1.4, kind: "needed" },
          ]}
          tickLabel={(value) => grade(value)}
          accessibilityLabel="Notenskala 1,7 bei Ziel 1,5"
        />
      </Card>

      <Card label="Verlauf, Fenster & Wochen">
        <DayBars
          title="Karten pro Tag"
          values={DAY_VALUES}
          color={colors.accentText}
          summary="54 Karten in 7 Tagen"
          describe={(i) => `${DAY_LABELS[i] ?? ""}: ${count(DAY_VALUES[i] ?? 0, "Karte", "Karten")}`}
          axis={[
            { index: 0, text: "Mo" },
            { index: 3, text: "Do" },
            { index: 6, text: "So" },
          ]}
        />
        <View style={styles.weeks}>
          <WeekBox look={{ fill: theme.tint(moduleColour(look, 1), "lecture") }} style={styles.weekBox} />
          <WeekBox look={{ outline: colors.borderStrong, hatch: colors.borderStrong }} style={styles.weekBox} />
          <WeekBox look={{ rule: colors.borderStrong }} style={styles.weekBox} />
          <StyleLegend entries={STYLE_ENTRIES} />
        </View>
      </Card>

      <Card label="Seiten zum Wischen">
        <View style={styles.wrap}>
          <Button label="Zurück" variant="quiet" onPress={() => setPage((n) => Math.max(0, n - 1))} />
          <Button label="Weiter" variant="quiet" onPress={() => setPage((n) => Math.min(2, n + 1))} />
        </View>
        <View onLayout={(e) => setPagerWidth(e.nativeEvent.layout.width)}>
          {pagerWidth > 0 ? (
            <Pager
              count={3}
              index={page}
              onIndex={setPage}
              width={pagerWidth}
              heightOf={(index) => 40 + index * 30}
              renderPage={(index) => <Txt variant="body">{`Seite ${index + 1} von 3, jede höher als die davor`}</Txt>}
            />
          ) : null}
        </View>
      </Card>
      <View style={styles.poster}>
        <Poster
          headline="Ein Satz, ein Bild."
          text="Bei großer Schrift gibt zuerst das Bild nach."
          art={(size) => <View style={[styles.disc, { width: size, height: size, borderColor: colors.accent }]} />}
          quiet={<Button label="Später" variant="quiet" wide onPress={() => setLastAction("Plakat: Später")} />}
        >
          <Button
            label="Aufschließen"
            variant="main"
            large
            wide
            onPress={() => setLastAction("Plakat: Aufschließen")}
          />
        </Poster>
      </View>

      <Sheet visible={sheetOpen} title="Beispiel-Sheet" onClose={() => setSheetOpen(false)}>
        <Txt variant="body">Dieses Sheet prüft Modal, SheetBar und Tastatur-Abstand isoliert.</Txt>
        <TextField label="Sheet-Notiz" value={sheetNote} onChangeText={setSheetNote} />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: SPACE.m },
  wrap: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: SPACE.s },
  gauges: { flexDirection: "row", alignItems: "center", gap: SPACE.l },
  gaugeMeta: { flex: 1, gap: SPACE.s },
  weeks: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: SPACE.s },
  poster: { height: 620, borderRadius: RADIUS.card, overflow: "hidden" },
  disc: { borderRadius: RADIUS.pill, borderWidth: SPACE.xl },
  weekBox: { width: 24, height: 18, borderRadius: RADIUS.cell, overflow: "hidden" },
});
