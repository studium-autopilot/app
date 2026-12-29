import { useState } from "react";
import { StyleSheet, View } from "react-native";
import {
  ActionTile,
  AreaHead,
  Button,
  Card,
  ChoiceChips,
  CopyButton,
  count,
  DateBlock,
  EmptyState,
  joinParts,
  LinkCard,
  LockCard,
  moduleColour,
  NewsDot,
  NoticeLine,
  Pill,
  SearchField,
  Segmented,
  SPACE,
  StatusMark,
  IconButton,
  StepButton,
  Swatch,
  TextField,
  Tile,
  TileGrid,
  ToggleChips,
  Txt,
  UnofficialMark,
  useTheme,
} from "../../ui";

const SEGMENTS = [
  { key: "overview" as const, label: "Überblick" },
  { key: "docs" as const, label: "Unterlagen", news: 3 },
  { key: "plan" as const, label: "Plan" },
];

const CHOICES = [
  { key: "bachelor" as const, label: "Bachelor" },
  { key: "master" as const, label: "Master" },
  { key: "lehramt" as const, label: "Lehramt" },
];

const TAGS = [
  { key: "pflicht" as const, label: "Pflicht" },
  { key: "wahl" as const, label: "Wahl" },
  { key: "seminar" as const, label: "Seminar" },
];

const LINKS = [
  { name: "Portal", symbol: "building.columns", layout: "stacked", lead: true },
  { name: "Bibliothek", symbol: "books.vertical", layout: "stacked" },
  { name: "WLAN", about: "Einrichtung", symbol: "wifi", layout: "beside" },
] as const;

export function PrimitivesSection() {
  const { colors, look } = useTheme();
  const [step, setStep] = useState(2);
  const [textValue, setTextValue] = useState("S100 Mathe");
  const [noteValue, setNoteValue] = useState("Kapitel 3 und 4 wiederholen.");
  const [query, setQuery] = useState("");
  const [segment, setSegment] = useState<"overview" | "docs" | "plan">("overview");
  const [choice, setChoice] = useState<"bachelor" | "master" | "lehramt">("bachelor");
  const [chosen, setChosen] = useState<ReadonlySet<string>>(() => new Set(["pflicht"]));
  const [taps, setTaps] = useState(0);

  const toggleTag = (key: string, on: boolean) => {
    setChosen((prev) => {
      const next = new Set(prev);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });
  };

  return (
    <View style={styles.section}>
      <AreaHead>Bausteine</AreaHead>
      <Card label="Schaltflächen">
        <View style={styles.wrap}>
          <Button label="Speichern" variant="main" onPress={() => setTaps((n) => n + 1)} />
          <Button label="Empfohlen" variant="recommended" onPress={() => setTaps((n) => n + 1)} />
          <Button label="Abbrechen" variant="normal" onPress={() => setTaps((n) => n + 1)} />
          <Button label="Später" variant="quiet" onPress={() => setTaps((n) => n + 1)} />
          <Button label="Löschen" variant="normal" destructive icon="trash" onPress={() => setTaps((n) => n + 1)} />
        </View>
        <View style={styles.wrap}>
          <Button label="Klein" small icon="plus" onPress={() => setTaps((n) => n + 1)} />
          <Button label="Gesperrt" disabled onPress={() => setTaps((n) => n + 1)} />
          <Button label="Lädt" busy onPress={() => setTaps((n) => n + 1)} />
          <CopyButton text="SA-DEMO-42" />
          <IconButton icon="line.3.horizontal.decrease.circle" label="Filtern" onPress={() => setTaps((n) => n + 1)} />
        </View>
        <View style={styles.wrap}>
          <Button label="Bündig links" variant="quiet" flush="leading" onPress={() => setTaps((n) => n + 1)} />
          <View style={styles.stepper}>
            <StepButton
              icon="minus"
              label="Weniger"
              disabled={step <= 0}
              onPress={() => setStep((s) => Math.max(0, s - 1))}
            />
            <Txt variant="label" tabular>
              {count(step, "Punkt", "Punkte")}
            </Txt>
            <StepButton
              icon="plus"
              label="Mehr"
              disabled={step >= 5}
              onPress={() => setStep((s) => Math.min(5, s + 1))}
            />
          </View>
          <Txt variant="small" tone="muted">
            {count(taps, "Klick", "Klicks")}
          </Txt>
        </View>
      </Card>

      <Card label="Kacheln & Marken">
        <TileGrid columns={2}>
          <Tile
            label="Nächste Frist"
            value="Mi 18.11."
            sub={joinParts("Abgabe Blatt 4", "12:00")}
            category="deadline"
            highlight="warn"
          />
          <Tile label="Lernplan" value="65 %" sub="13 von 20 Kapiteln" bar={0.65} category="learning" />
          <Tile label="Prüfungen" value="3" sub="nächste in 74 Tagen" category="exam" />
          <Tile label="Unterlagen" value="7 neu" sub="5 Kurse" category="documents" />
        </TileGrid>
        <View style={styles.wrap}>
          <Pill label="Neutral" tone="neutral" />
          <Pill label="Akzent" tone="accent" />
          <Pill label="Bestanden" tone="good" />
          <Pill label="Frist" tone="warn" />
          <Pill label="Prüfung" tone="bad" />
          <Pill label="Inoffiziell" tone="info" symbol="info.circle" />
        </View>
        <View style={styles.wrap}>
          <StatusMark text="jetzt bis 12:00" emphasis="now" />
          <StatusMark text="heute ab 13:00" emphasis="soon" symbol="phone" />
          <StatusMark text="morgen ab 10:00" emphasis="later" />
        </View>
        <View style={styles.actions}>
          <ActionTile
            label="Termin"
            icon="calendar.badge.plus"
            recommended
            onPress={() => setTaps((n) => n + 1)}
            accessibilityLabel="Termin buchen"
          />
          <ActionTile label="E-Mail" icon="envelope" onPress={() => setTaps((n) => n + 1)} />
          <ActionTile label="Anrufen" icon="phone" onPress={() => setTaps((n) => n + 1)} />
        </View>
        <TileGrid columns={3}>
          {LINKS.map((link) => (
            <LinkCard
              key={link.name}
              {...link}
              onPress={() => setTaps((n) => n + 1)}
              accessibilityLabel={link.name}
              accessibilityHint="Zählt einen Tipp"
            />
          ))}
        </TileGrid>
        <View style={styles.wrap}>
          <DateBlock date="2026-11-18" color={colors.warn} />
          <DateBlock date="2027-02-08" color={colors.bad} />
          <Swatch color={moduleColour(look, 1)} />
          <Swatch color={moduleColour(look, 2)} />
          <Swatch color={moduleColour(look, 3)} />
          <NewsDot />
          <UnofficialMark text="Inoffiziell: ab 08:30" official="Laut Alma ab 08:15." />
        </View>
      </Card>

      <Card label="Eingaben & Auswahl">
        <TextField label="Modultitel" value={textValue} onChangeText={setTextValue} placeholder="Modul eingeben" />
        <TextField label="Benutzername" value="zxabc01" onChangeText={() => undefined} problem="Uni-Login abgelehnt." />
        <TextField label="Notiz" value={noteValue} onChangeText={setNoteValue} multiline />
        <SearchField value={query} onChange={setQuery} placeholder="In Galerie suchen" />
        <Txt variant="small" tone="muted">
          {query ? `Suche: ${query}` : "Keine Suche aktiv."}
        </Txt>
        <Segmented options={SEGMENTS} value={segment} onChange={setSegment} />
        <ChoiceChips label="Abschluss" options={CHOICES} value={choice} onChange={setChoice} />
        <ToggleChips options={TAGS} chosen={chosen} onToggle={toggleTag} />
      </Card>

      <Card compact label="Kompakte Karte">
        <NoticeLine text="Nur im Uni-Netz oder mit eduVPN erreichbar.">
          <Button label="Aktualisieren" variant="quiet" onPress={() => setTaps((n) => n + 1)} />
        </NoticeLine>
      </Card>

      <EmptyState
        text="Noch keine Einträge vorhanden."
        action={{ label: "Eintrag anlegen", onPress: () => setTaps((n) => n + 1) }}
      />
      <LockCard title="Postfach" text="Verbinde deinen Uni-Login, um Mails zu sehen." />
      <LockCard title="Postfach" text="Verbinde deinen Uni-Login." lock="refused" />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: SPACE.m },
  wrap: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: SPACE.s },
  actions: { flexDirection: "row", gap: SPACE.s },
  stepper: { flexDirection: "row", alignItems: "center", gap: SPACE.s },
});
