import {
  addDays,
  isOtherProgramme,
  type IsoDate,
  type SemesterWeeks,
  type WeekPosition,
} from "@studium-autopilot/core";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useIsFocused } from "expo-router/react-navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { useSnapshotSelector } from "../../../state/store";
import { Card, joinParts, monthShort, RIVER, SPACE, Txt, useLayout, useReduceMotion, useTheme } from "../../../ui";
import { useScrub } from "../../../ui/charts";
import { useOpenExam } from "../../dates/useOpenExam";
import { eventHref } from "../../model/events";
import { useNow } from "../../model/useNow";
import { useMissingData } from "../useDataState";
import { frameFor, WIDE } from "./frame";
import { clothPath } from "./art/Marks";
import { lightAt } from "./light";
import { datesOfWeek, riverOf, type RiverDate } from "./riverModel";
import { RiverScene } from "./RiverScene";
import { allWritten, headOfWeek, headToday, portsAhead, portsOfWeek, type Port } from "./riverWords";
import { moonPhase, sunAt } from "./sun";

/** How long a week stays after the finger lifted, before the boat drifts back to today: long enough to read it and tap a date. */
const STAY = 4000;

export interface RiverCardProps {
  semester: SemesterWeeks;
  position: WeekPosition;
  studySemester: number | null;
  today: IsoDate;
  /** The card's width in its first frame; then it is measured. */
  width: number;
  /** Flatter, the head on one line: an iPad in landscape, where the week under it reaches the screen's bottom. */
  low?: boolean;
}

/**
 * Heute's lead card: the semester as the Neckar in Tübingen. Every week is a plane tree in the colours of its month, today is the
 * Stocherkahn, the deadlines and exams ahead are its flags and an exam period the Neckarbrücke; under the water the next dates in
 * words. It is lit as Tübingen is at this minute. A finger along the river moves the boat to any week and shows what it holds.
 */
export function RiverCard({ semester, position, studySemester, today, width: first, low = false }: RiverCardProps) {
  const study = useSnapshotSelector((s) => s.study);
  const { ms, now } = useNow();
  const { regular, largeText } = useLayout();
  const missing = useMissingData();
  const focused = useIsFocused();
  const still = useReduceMotion();
  const openExam = useOpenExam();
  const [width, setWidth] = useState(first);
  const river = useMemo(() => riverOf(study, semester, today), [study, semester, today]);
  const frame = useMemo(() => frameFor(width, river, low), [width, river, low]);
  const minute = Math.floor(ms / 60_000);
  const sky = useMemo(() => {
    const sun = sunAt(minute * 60_000);
    return { sun, light: lightAt(sun), moon: moonPhase(minute * 60_000) };
  }, [minute]);
  const scrub = useScrub(river.weeks.length);
  const week = scrub.index === null ? null : (semester.weeks[scrub.index] ?? null);
  const { pick } = scrub;
  const back = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stay = () => {
    if (back.current) clearTimeout(back.current);
    back.current = setTimeout(() => pick(null), STAY);
  };
  const hold = () => {
    if (back.current) clearTimeout(back.current);
  };
  useEffect(() => hold, []);
  // Each week the boat passes is felt, as a picker's rows are.
  const felt = useRef<number | null>(null);
  useEffect(() => {
    if (scrub.index !== null && scrub.index !== felt.current) void Haptics.selectionAsync();
    felt.current = scrub.index;
  }, [scrub.index]);

  const wide = width >= WIDE;
  const head = week ? headOfWeek(week, today) : headToday(river, position, today);
  const ports = week
    ? portsOfWeek(datesOfWeek(river, week.monday), today, wide && !largeText ? 3 : 2)
    : portsAhead({
        river,
        semester,
        position,
        calendar: study.calendar,
        today,
        missing,
        noExams: isOtherProgramme(study.profile),
      });
  const open = (entry: RiverDate) => (entry.kind === "exam" ? openExam(entry.id) : router.push(eventHref(entry.id)));
  const step = (by: number) => {
    const here = scrub.index ?? river.weeks.findLastIndex((entry) => entry.monday <= today);
    pick(Math.max(0, Math.min(river.weeks.length - 1, here + by)));
    stay();
  };
  const ink = { color: sky.light.ink };
  // A week with less to say never pulls the page up under the finger: the foot keeps the most it took until the boat is back.
  const [foot, setFoot] = useState(0);
  return (
    <Card flush>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={joinParts("Semesterverlauf", semester.semester.name)}
        accessibilityValue={{ text: `${head.title}, ${head.sub}` }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(event) => step(event.nativeEvent.actionName === "increment" ? 1 : -1)}
        style={styles.river}
        {...scrub.handlers}
        onLayout={(event) => {
          scrub.handlers.onLayout?.(event);
          setWidth(Math.round(event.nativeEvent.layout.width));
        }}
        onResponderGrant={(event) => {
          hold();
          scrub.handlers.onResponderGrant?.(event);
        }}
        onResponderRelease={(event) => {
          scrub.handlers.onResponderRelease?.(event);
          stay();
        }}
        onResponderTerminate={(event) => {
          scrub.handlers.onResponderTerminate?.(event);
          stay();
        }}
      >
        <RiverScene
          river={river}
          frame={frame}
          light={sky.light}
          sun={sky.sun}
          moon={sky.moon}
          minute={now.minute}
          shown={week ? addDays(week.monday, 3) : today}
          done={!week && allWritten(river, position)}
          moving={focused && !still}
          glide={!still}
        />
        <View style={[styles.head, wide ? styles.headWide : null]}>
          <View style={[styles.words, wide && low && !largeText ? styles.oneLine : null]}>
            <Txt variant="display" style={ink}>
              {head.title}
            </Txt>
            <Txt variant="meta" weight="medium" style={ink}>
              {head.sub}
            </Txt>
          </View>
          {/* An iPhone's greeting names the semester. */}
          {regular ? (
            <View style={styles.semester}>
              <Txt variant="meta" weight="medium" style={ink}>
                {semester.semester.name}
              </Txt>
              {studySemester ? <Txt variant="meta" weight="medium" style={ink}>{`${studySemester}. FS`}</Txt> : null}
            </View>
          ) : null}
        </View>
        {river.weeks.map((entry, i) =>
          i < river.weeks.length - 2 && entry.month !== river.weeks[i - 1]?.month ? (
            <View key={entry.monday} style={[styles.month, { left: frame.x(entry.monday) }]}>
              <Txt variant="label" style={{ color: RIVER.snow }}>
                {monthShort(entry.month)}
              </Txt>
            </View>
          ) : null,
        )}
      </View>
      <View
        style={[largeText ? null : styles.ports, week ? { minHeight: foot } : null]}
        onLayout={(event) => {
          const { height } = event.nativeEvent.layout;
          setFoot(week ? Math.max(foot, height) : height);
        }}
      >
        {ports.map((port, i) => (
          <PortView
            key={port.key}
            port={port}
            first={i === 0}
            stacked={largeText}
            flat={wide && !largeText}
            onOpen={open}
          />
        ))}
      </View>
    </Card>
  );
}

/** One of the next dates: how far off in the serif, then what and when, behind its flag; `flat`, both side by side. */
function PortView({
  port,
  first,
  stacked,
  flat,
  onOpen,
}: {
  port: Port;
  first: boolean;
  stacked: boolean;
  flat: boolean;
  onOpen: (entry: RiverDate) => void;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const { pad } = useLayout();
  const { entry } = port;
  const ground = port.near ? theme.tint(colors.warn, "soft", colors.card) : colors.card;
  return (
    <Pressable
      disabled={!entry}
      accessibilityRole={entry ? "button" : undefined}
      onPress={entry ? () => onOpen(entry) : undefined}
      style={({ pressed }) => [
        styles.port,
        stacked ? null : styles.beside,
        flat ? styles.flat : null,
        { paddingHorizontal: pad, backgroundColor: pressed ? colors.surface2 : ground, borderColor: colors.border },
        first ? null : stacked ? styles.lineOver : styles.lineBefore,
      ]}
    >
      {port.kind ? (
        <Svg width={13} height={18} viewBox="-1.4 -1 13 18" style={flat ? null : styles.flag}>
          <Path d="M0 0V16" stroke={colors.muted} strokeWidth={1.4} strokeLinecap="round" />
          <Path d={clothPath(port.kind, 0.95)} fill={RIVER[port.kind]} />
        </Svg>
      ) : null}
      <View style={[styles.words, flat ? styles.flatWords : null]}>
        <Txt variant="section" tabular style={port.near ? { color: theme.ink(colors.warn, ground) } : null}>
          {port.when}
        </Txt>
        <View style={flat ? styles.words : null}>
          {port.what ? (
            <Txt variant="denseTitle" numberOfLines={flat ? 1 : undefined}>
              {port.what}
            </Txt>
          ) : null}
          {port.date ? (
            <Txt variant="meta" tone="muted">
              {port.date}
            </Txt>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  river: { overflow: "hidden" },
  head: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    padding: SPACE.m,
    paddingLeft: SPACE.l,
    flexDirection: "row",
    gap: SPACE.m,
    pointerEvents: "none",
  },
  headWide: { paddingVertical: SPACE.l, paddingHorizontal: SPACE.xl },
  words: { flex: 1, minWidth: 0 },
  oneLine: { flexDirection: "row", alignItems: "baseline", gap: SPACE.m },
  semester: { alignItems: "flex-end" },
  month: { position: "absolute", bottom: SPACE.s, pointerEvents: "none" },
  ports: { flexDirection: "row", alignItems: "stretch" },
  port: { flexDirection: "row", gap: SPACE.s, paddingTop: SPACE.m, paddingBottom: SPACE.m },
  beside: { flex: 1, minWidth: 0 },
  flat: { alignItems: "center" },
  flatWords: { flexDirection: "row", alignItems: "center", gap: SPACE.m },
  lineBefore: { borderLeftWidth: StyleSheet.hairlineWidth },
  lineOver: { borderTopWidth: StyleSheet.hairlineWidth },
  flag: { marginTop: SPACE.xs },
});
