import { isOtherProgramme, type DashboardTiles, type IsoDate, type SemesterWeeks } from "@studium-autopilot/core";
import { router } from "expo-router";
import { useIsFocused } from "expo-router/react-navigation";
import { useMemo, useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { useSnapshotSelector } from "../../../state/store";
import { Card, joinParts, monthShort, RIVER, SPACE, textScale, Txt, TYPE, useLayout, useTheme } from "../../../ui";
import { useOpenExam } from "../../dates/useOpenExam";
import { eventHref } from "../../model/events";
import { useNow } from "../../model/useNow";
import { laidStones, STONES } from "../church/stones";
import { useNewStones } from "../church/useNewStones";
import { waitingModules } from "../church/waiting";
import { useDesk } from "../desk/useDesk";
import { hillView } from "../hill/hillModel";
import { frameFor, WIDE } from "../river/frame";
import { datesOfWeek, riverOf, type RiverDate } from "../river/riverModel";
import { allWritten, headOfWeek, headToday, portsAhead, portsOfWeek } from "../river/riverWords";
import { useSky } from "../scene/useSky";
import { dateIn } from "../todayHead";
import { useMissingData } from "../useDataState";
import { useNoExamReason } from "../useNoExamReason";
import { Numbers } from "./Numbers";
import { numbersOf } from "./numberModel";
import { PanoramaHead, usePanoramaHead } from "./PanoramaHead";
import { PanoramaScene } from "./PanoramaScene";
import { Ports } from "./Ports";
import { useOutOfSight, type Scrolled } from "./useOutOfSight";
import { useStill } from "./useStill";
import { useWeekScrub } from "./useWeekScrub";

export interface PanoramaCardProps {
  semester: SemesterWeeks;
  tiles: DashboardTiles;
  today: IsoDate;
  /** The card's width in its first frame; then it is measured. */
  width: number;
  /** The lists stand beside it and name the next dates: only a week the student looks at shows its own. */
  listed: boolean;
  /** Called by the page as it scrolls: the picture rests once it is out of sight. */
  scrolled: Scrolled;
}

/**
 * Heute's lead card: the greeting in the sky over Tübingen, and under it everything Heute counts as one place in one picture, lit
 * as the town is at this minute. Below stand the numbers, each under its place, then the next dates. A finger along the river
 * moves the boat to any week and shows what it holds.
 */
export function PanoramaCard({ semester, tiles, today, width: first, listed, scrolled }: PanoramaCardProps) {
  const study = useSnapshotSelector((s) => s.study);
  const { ms, now } = useNow();
  const { largeText } = useLayout();
  const { fontScale } = useWindowDimensions();
  const { colors } = useTheme();
  const missing = useMissingData();
  const noExamReason = useNoExamReason(today);
  const focused = useIsFocused();
  const still = useStill();
  const openExam = useOpenExam();
  const sky = useSky(ms);
  const [width, setWidth] = useState(first);
  const wide = width >= WIDE;
  const position = tiles.week;

  const river = useMemo(() => riverOf(study, semester, today), [study, semester, today]);
  const here = river.weeks.findLastIndex((entry) => entry.monday <= today);
  const scrub = useWeekScrub(river.weeks.length, here);
  const week = scrub.index === null ? null : (semester.weeks[scrub.index] ?? null);
  const head = week ? headOfWeek(week, today) : headToday(river, position, today);

  const name = study.profile.firstName;
  const { inset, height: guess } = usePanoramaHead(width, now.minute, name, wide && !largeText ? 1 : 2);
  // The week says its name alone; what isn't a week says until when.
  const second = week === null && position.kind !== "lectures" ? joinParts(head.title, head.sub) : head.title;
  const room = width - 2 * inset;
  const day = week
    ? head.sub
    : dateIn(today, wide && !largeText ? room / 2 : room, TYPE.meta * textScale("meta", fontScale));
  const lines = wide && !largeText ? [joinParts(day, second)] : [day, second];
  const [words, setWords] = useState<number | null>(null);
  const frame = useMemo(() => frameFor(width, river, words ?? guess), [width, river, words, guess]);

  const inSight = !useOutOfSight(scrolled, frame.height) && focused;

  const other = isOtherProgramme(study.profile);
  const desk = useDesk(other);
  const ects = other ? null : tiles.ects;
  const hill = useMemo(
    () => (other ? null : hillView(tiles.grade, tiles.targetGrade, study.catalog.grades)),
    [other, tiles.grade, tiles.targetGrade, study.catalog.grades],
  );
  // A programme without its ECTS in the app has the church as it stands in Tübingen.
  const laid = ects ? laidStones(ects.earned, ects.total, ects.complete) : STONES.length;
  const stones = useNewStones(laid, inSight, still);
  const waiting = useMemo(() => (other ? 0 : waitingModules(study, today)), [other, study, today]);

  const ports = week
    ? portsOfWeek(datesOfWeek(river, week.monday), today, wide && !largeText ? 3 : 2)
    : listed
      ? []
      : portsAhead({
          river,
          semester,
          position,
          calendar: study.calendar,
          today,
          missing,
          noExams: other,
          noExamReason,
        });
  const open = (entry: RiverDate) => (entry.kind === "exam" ? openExam(entry.id) : router.push(eventHref(entry.id)));
  // A week with less to say never pulls the page up under the finger: the foot keeps the most it took until the boat is back.
  const [foot, setFoot] = useState(0);
  return (
    <Card flush>
      <View>
        <PanoramaHead
          minute={now.minute}
          name={name}
          width={width}
          lines={lines}
          ink={sky.light.ink}
          onHeight={(height) => height > 0 && setWords(Math.round(height))}
        />
        <View
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={joinParts("Semesterverlauf", semester.semester.name)}
          // As ARIA names it, which React Native reads too: the web ignores `accessibilityValue`.
          aria-valuemin={1}
          aria-valuemax={river.weeks.length}
          aria-valuenow={(scrub.index ?? here) + 1}
          aria-valuetext={`${head.title}, ${head.sub}`}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={(event) => scrub.step(event.nativeEvent.actionName === "increment" ? 1 : -1)}
          style={styles.river}
          {...scrub.keys}
          {...scrub.handlers}
          onLayout={(event) => {
            scrub.handlers.onLayout?.(event);
            // Behind another page it measures nothing: the picture keeps its last size.
            const measured = Math.round(event.nativeEvent.layout.width);
            if (measured > 0) setWidth(measured);
          }}
          onResponderGrant={(event) => {
            scrub.hold();
            scrub.handlers.onResponderGrant?.(event);
          }}
          onResponderRelease={(event) => {
            scrub.handlers.onResponderRelease?.(event);
            scrub.stay();
          }}
          onResponderTerminate={(event) => {
            scrub.handlers.onResponderTerminate?.(event);
            scrub.stay();
          }}
        >
          <PanoramaScene
            river={river}
            frame={frame}
            sky={sky}
            today={today}
            looked={week?.monday ?? null}
            cargo={desk.cargo}
            waiting={waiting}
            minute={now.minute}
            stones={stones}
            hill={hill}
            done={!week && allWritten(river, position)}
            inFront={inSight}
            still={still}
          />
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
      </View>
      <View
        style={week ? { minHeight: foot } : null}
        onLayout={(event) => {
          const { height } = event.nativeEvent.layout;
          setFoot(week ? Math.max(foot, height) : height);
        }}
      >
        {week && listed ? null : (
          <Numbers numbers={numbersOf(desk.view, ects, hill)} width={width} inset={inset} stacked={largeText} />
        )}
        {ports.length ? (
          <View style={week && listed ? null : [styles.ports, { borderColor: colors.border }]}>
            <Ports ports={ports} inset={inset} stacked={largeText} flat={wide && !largeText} onOpen={open} />
          </View>
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  river: { overflow: "hidden" },
  month: { position: "absolute", bottom: SPACE.xs, pointerEvents: "none" },
  ports: { borderTopWidth: StyleSheet.hairlineWidth },
});
