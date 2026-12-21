import { isOtherProgramme, type DashboardTiles, type IsoDate } from "@studium-autopilot/core";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { shallowEqual, useSnapshotSelector } from "../../state/store";
import { openPage } from "../../runtime/navigation";
import { cardsTile, learningTile } from "../learning/todayModel";
import { examTileTime } from "./examTile";
import { gradeTile } from "./gradeTile";
import { learnTileText } from "./learnTileText";
import { eventHref, eventTitle } from "../model/events";
import { useOpenExam } from "../dates/useOpenExam";
import {
  type Category,
  CATEGORY_EDGE,
  CategoryEdge,
  dateWithDistance,
  distance,
  endsSoon,
  guessWord,
  joinParts,
  keepParts,
  LINE_GAP,
  orientationLine,
  PRESSED_OPACITY,
  ProgressBar,
  RADIUS,
  shortDate,
  SPACE,
  tileColours,
  time,
  Txt,
  useTheme,
} from "../../ui";

/** Space between the tiles, and their inner padding: the first screen of a phone holds what Obsidian's dashboard holds. */
const GAP = SPACE.s;

/**
 * Heute on an iPhone, at a glance, at Obsidian's density (Philip, 11.11., his iPhone's Obsidian dashboard beside the app: "Bei
 * Obsidian bekomme ich auf einer Seite alle wichtigen Infos"): the next deadline across the width, then two tiles a row, the
 * next exam and Lernen, ECTS with the Orientierungsprüfung and the Gesamtnote. The semester is in the title line and the
 * strip. Small capitals, the bar beside the label, values in the serif at section size (a number with its unit, on two lines
 * where it must: "2 Std. / 35 Min."), words in the dense rows' title at most two lines (each tile opens the whole).
 */
export function TodayGlance({ tiles, today }: { tiles: DashboardTiles; today: IsoDate }) {
  const study = useSnapshotSelector((s) => s.study);
  const openExam = useOpenExam();
  const other = isOtherProgramme(study.profile);
  const deadline = tiles.nextDeadline;
  const exam = tiles.nextExams[0];
  const orientation = tiles.ects.orientation;
  const overall = gradeTile(tiles.grade, tiles.targetGrade, study.catalog.grades);
  const soon = deadline ? endsSoon(deadline.running ? deadline.end : deadline.keyDate, today) : false;
  const deadlineTile = (
    <MiniTile
      label="Nächste Frist"
      category="deadline"
      warn={soon}
      onPress={deadline ? () => router.push(eventHref(deadline.event.id)) : undefined}
      title={deadline ? eventTitle(deadline.event) : "keine"}
      sub={
        deadline
          ? deadline.running
            ? joinParts(
                "läuft",
                `bis ${shortDate(deadline.end, today)}${deadline.keyMinute !== undefined ? `, ${time(deadline.keyMinute)}` : ""}`,
              )
            : joinParts(
                dateWithDistance(deadline.keyDate, today),
                deadline.keyMinute !== undefined && time(deadline.keyMinute),
              )
          : "in den nächsten Wochen"
      }
    />
  );
  // A programme the app doesn't have yet: no exam, ECTS or grade (only its regulations fill them), the cards in Lernen's place.
  if (other) {
    return (
      <View style={styles.glance}>
        {deadlineTile}
        <CardsTile />
      </View>
    );
  }
  return (
    <View style={styles.glance}>
      {deadlineTile}
      <View style={styles.pair}>
        <MiniTile
          label="Nächste Prüfung"
          half
          category="exam"
          onPress={exam ? () => openExam(exam.event.id) : () => openPage("/pruefungen")}
          title={exam ? eventTitle(exam.event) : "Termin folgt"}
          sub={
            exam
              ? joinParts(
                  shortDate(exam.date, today),
                  distance(exam.date, today),
                  examTileTime(exam, today),
                  guessWord(exam),
                )
              : undefined
          }
        />
        <LearnTile />
      </View>
      <View style={styles.pair}>
        <MiniTile
          label="ECTS"
          half
          bar={tiles.ects.earned / tiles.ects.total}
          value={String(tiles.ects.earned)}
          unit={`/ ${tiles.ects.total}`}
          // "Orientierungsprüfung 0 / 24" took two lines of a half tile.
          sub={!orientation ? undefined : orientationLine(orientation)}
          onPress={() => openPage("/studium")}
        />
        <MiniTile
          label="Gesamtnote"
          half
          title={overall.words ? overall.value : undefined}
          value={overall.words ? undefined : overall.value}
          sub={overall.sub}
          onPress={() => openPage("/studium")}
        />
      </View>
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
  const learn = learningTile(plan, learning.due.new + learning.due.review + learning.due.learning);
  return (
    <MiniTile
      label="Lernen"
      category="learning"
      half
      {...learnTileText(learn.value)}
      sub={learn.sub}
      onPress={() => openPage("/lernplan")}
    />
  );
}

interface MiniTileProps {
  label: string;
  category?: Category;
  /** Something waits for the student (a deadline within a week): tinted, as the iPad's tile. */
  warn?: boolean;
  /** A text value, at most two lines. */
  title?: string;
  /** A short value in the serif, with an optional smaller unit after it ("0" "/ 180", "1. FS" "WS 2026/27"). */
  value?: string;
  unit?: string;
  sub?: string;
  /** Share 0–1, as a thin bar beside the label. */
  bar?: number;
  /** One of two tiles in a row. */
  half?: boolean;
  onPress?: () => void;
}

function MiniTile({ label, category = "neutral", warn, title, value, unit, sub, bar, half, onPress }: MiniTileProps) {
  const {
    background,
    border,
    edge,
    label: labelColour,
    bar: barColour,
  } = tileColours(useTheme(), category, warn === true);
  const frame = warn ? 1 : StyleSheet.hairlineWidth;
  const body: ReactNode = (
    <View
      style={[
        styles.tile,
        {
          backgroundColor: background,
          borderColor: border,
          borderTopColor: edge,
          borderWidth: frame,
          paddingTop: SPACE.s + CATEGORY_EDGE - frame,
        },
      ]}
    >
      <CategoryEdge color={edge} frame={frame} />
      <View style={styles.head}>
        <Txt variant="caps" tone="muted" numberOfLines={1} style={labelColour ? { color: labelColour } : null}>
          {label}
        </Txt>
        {bar !== undefined ? (
          <View style={styles.bar}>
            <ProgressBar share={bar} height={4} color={barColour} />
          </View>
        ) : null}
      </View>
      {title !== undefined ? <Txt variant="denseTitle">{title}</Txt> : null}
      {value !== undefined ? (
        <View style={styles.value}>
          <Txt variant="section" tabular numberOfLines={2}>
            {value}
          </Txt>
          {unit ? (
            <Txt variant="meta" tone="muted" numberOfLines={1} style={styles.unit}>
              {unit}
            </Txt>
          ) : null}
        </View>
      ) : null}
      {sub ? (
        // Breaks only between its parts: "16 / Karten" stood on two lines (review o1).
        <Txt variant="meta" tone="muted">
          {keepParts(sub)}
        </Txt>
      ) : null}
    </View>
  );
  if (!onPress) return <View style={half ? styles.half : null}>{body}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [half ? styles.half : null, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  glance: { gap: GAP },
  pair: { flexDirection: "row", gap: GAP },
  // Only across a row: in the page's column a flex basis of 0 would take the full-width tile's height.
  half: { flex: 1, minWidth: 0 },
  tile: {
    flexGrow: 1,
    borderRadius: RADIUS.card,
    paddingHorizontal: SPACE.m,
    paddingBottom: SPACE.s,
    gap: LINE_GAP,
    overflow: "hidden",
  },
  head: { flexDirection: "row", alignItems: "center", gap: SPACE.s, minHeight: 16 },
  // The bar sits on the label's line, as in Obsidian's tiles; its own top margin is dropped there.
  bar: { flex: 1, marginTop: -4 },
  value: { flexDirection: "row", alignItems: "baseline", gap: 5, flexWrap: "wrap" },
  unit: { flexShrink: 1 },
});
