import { useState } from "react";
import { StyleSheet, View } from "react-native";
import {
  AreaHead,
  CompactRow,
  count,
  DenseRow,
  joinParts,
  MenuButton,
  MenuRow,
  moduleColour,
  Row,
  RowGroup,
  SettingRow,
  SPACE,
  SwipeRow,
  SwitchRow,
  useTheme,
} from "../../ui";

export function RowsSection() {
  const { colors, look } = useTheme();
  const [chapterDone, setChapterDone] = useState(false);
  const [picked, setPicked] = useState(true);
  const [read, setRead] = useState(false);
  const [notify, setNotify] = useState(true);
  const [beforeLecture, setBeforeLecture] = useState(false);
  const [appearance, setAppearance] = useState<"light" | "dark">("light");
  const [examTerm, setExamTerm] = useState<"main" | "resit">("main");
  const [weekTime, setWeekTime] = useState<"full" | "half">("full");

  return (
    <View style={styles.section}>
      <AreaHead>Zeilen</AreaHead>
      <RowGroup label="DenseRow">
        <DenseRow
          title="Abgabe Übungsblatt 4"
          date={{ date: "2026-11-18", color: colors.warn }}
          states={[{ label: "in 2 Tagen", tone: "warn" }]}
          meta={joinParts("S100 Mathe", "12:00")}
          lead
          end={{ kind: "chevron" }}
          onPress={() => undefined}
        />
        <DenseRow
          title={joinParts("Kapitel 3", "Optimierung")}
          block={{ code: "S100", color: moduleColour(look, 1) }}
          states={chapterDone ? [{ label: "erledigt", tone: "good" }] : [{ label: "überfällig", tone: "warn" }]}
          meta="45 Min."
          end={{
            kind: "check",
            checked: chapterDone,
            onToggle: () => setChapterDone((v) => !v),
            label: "Kapitel abhaken",
          }}
          onPress={() => setChapterDone((v) => !v)}
        />
        <DenseRow
          title="Folien Sitzung 6"
          block={{ symbol: "doc", color: colors.info }}
          meta={joinParts("Neue Fassung", "S. 5–7 geändert")}
          value="PDF"
          end={{ kind: "safari" }}
          onPress={() => undefined}
        />
        <DenseRow
          title="Klausur B290 Global Strategy"
          block={{ code: "B290", color: moduleColour(look, 3) }}
          meta={joinParts("Fr 12.02.", "10:00")}
          end={{ kind: "check", checked: true, label: "Laut Alma angemeldet" }}
          seen
        />
      </RowGroup>

      <RowGroup label="SwipeRow">
        <SwipeRow
          right={{
            label: read ? "Ungelesen" : "Gelesen",
            icon: read ? "envelope.badge" : "envelope.open",
            onSwipe: () => setRead((v) => !v),
          }}
          left={{ label: "Löschen", icon: "trash", destructive: true, onSwipe: () => undefined }}
        >
          <DenseRow title="Nach rechts oder links wischen" meta={read ? "gelesen" : "ungelesen"} seen={read} />
        </SwipeRow>
      </RowGroup>

      <View>
        <RowGroup label="RowGroup held" held>
          <Row title="Neue Mail" />
          <Row title="Die Mail, die gerade gelesen wird" />
          <Row title="Ältere Mail" />
        </RowGroup>
      </View>

      <RowGroup label="Row & CompactRow">
        <Row
          symbol={{ name: "calendar", color: colors.accentText }}
          title="B.Sc. Economics and Business Administration"
          pills={[
            { label: "neu", tone: "info" },
            { label: "Pflicht", tone: "accent" },
          ]}
          meta={joinParts("180 ECTS", "6 Semester")}
          end={{ kind: "pick", picked }}
          onPress={() => setPicked((v) => !v)}
        />
        <Row
          symbol={{ name: "folder", color: colors.info }}
          title="Vorlesungsfolien"
          meta={count(6, "Unterlage", "Unterlagen")}
          expanded
          end={{ kind: "chevron" }}
          onPress={() => undefined}
        />
        <CompactRow
          title="@studium-autopilot/core"
          detail="Reine Logik ohne RN"
          state="Aktiv"
          onPress={() => undefined}
        />
      </RowGroup>

      <RowGroup label="Einstellungen & Formular">
        <SettingRow
          symbol="bell"
          title="Mitteilungen"
          detail="Erinnert an Fristen und Prüfungen"
          toggle={{ value: notify, onChange: setNotify }}
        />
        <SettingRow
          symbol="sun.max"
          title="Hell"
          picked={appearance === "light"}
          onPress={() => setAppearance("light")}
        />
        <SettingRow symbol="moon" title="Dunkel" picked={appearance === "dark"} onPress={() => setAppearance("dark")} />
        <SettingRow symbol="lock" title="Uni-Login" state="Gesperrt" detail="Passwort prüfen" tone="warn" disabled />
        <SwitchRow
          title="Vor der Vorlesung planen"
          detail="Ordnet Kapitel vor dem Vorlesungstermin ein"
          value={beforeLecture}
          onChange={setBeforeLecture}
        />
        <MenuRow
          title="Prüfung"
          value={examTerm}
          options={[
            { key: "main", label: "Haupttermin" },
            { key: "resit", label: "Nachholtermin" },
          ]}
          detail="Welchen Termin du planst"
          onChange={setExamTerm}
        />
      </RowGroup>

      <RowGroup
        label="Wochenzeit"
        accessory={
          <MenuButton
            label="Wochenzeit"
            value={weekTime}
            quiet="full"
            options={[
              { key: "full", label: "Volle Zeit" },
              { key: "half", label: "Halbe Zeit" },
            ]}
            onChange={setWeekTime}
          />
        }
      >
        <CompactRow title="Aktuelle Wahl" state={weekTime === "full" ? "Volle Zeit" : "Halbe Zeit"} />
      </RowGroup>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: SPACE.m },
});
