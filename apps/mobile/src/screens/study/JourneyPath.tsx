import type { IsoDate, MilestoneKind } from "@studium-autopilot/core";
import { Fragment, useMemo, useState } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { RADIUS, Txt, useLayout, useTheme } from "../../ui";
import { journeyLayout } from "./journeyGeometry";
import { JourneyList } from "./JourneyList";
import { Diamond, Goal, HERE, Label, Pin, Station, Stroke } from "./JourneyMarks";
import { spokenDetail, type JourneyView } from "./journeyModel";

const DOT = 3;

interface JourneyProps {
  view: JourneyView;
  today: IsoDate;
  selected: string | null;
  onSelect: (semester: string) => void;
}

/** The Studienreise: the winding path, or the same stacked from top to bottom at the accessibility text sizes. */
export function Journey(props: JourneyProps) {
  const { largeText } = useLayout();
  return largeText ? <JourneyList {...props} /> : <JourneyPath {...props} />;
}

/**
 * The Studienreise drawn (Obsidian's "Studienverlauf"): the path walked so far solid, the rest dotted; each semester a station
 * with its ECTS ring (pale planned, full done), stations past the regular study time in the deadline colour; the milestones
 * as diamonds, the degree as the goal with its date, and "Du bist hier" where today is. A tap on a station selects its
 * semester; a tap on a diamond or its label names it and its date in a bubble and selects its semester; a tap elsewhere on the
 * path closes the bubble. VoiceOver reads stations and diamonds in the order of the path. Geometry in `journeyGeometry`, the
 * marks in `JourneyMarks`.
 */
function JourneyPath({ view, today, selected, onSelect }: JourneyProps) {
  const theme = useTheme();
  const { colors } = theme;
  const { fontScale } = useWindowDimensions();
  const scale = Math.max(1, Math.min(fontScale, 1.6));
  const [width, setWidth] = useState(0);
  const [bubble, setBubble] = useState<MilestoneKind | null>(null);
  const layout = useMemo(
    () =>
      width > 0
        ? journeyLayout({
            width,
            scale,
            stops: view.stations.map((s) => ({ start: s.start, end: s.end, lines: s.lines })),
            goal: view.goal.lines,
            today,
            milestones: view.milestones.map((m) => ({ key: m.kind, date: m.at, behind: m.behind, label: m.label })),
            pin: view.goal.reached ? null : HERE,
          })
        : null,
    [width, scale, view, today],
  );
  const firstExtra = view.stations.findIndex((s) => s.extra);
  const extraFrom = layout && firstExtra >= 0 ? (layout.stations[firstExtra]?.at ?? Infinity) : Infinity;
  const late = colors.warn;
  const opened = view.milestones.find((m) => m.kind === bubble);
  const openedSpot = layout?.diamonds.find((d) => d.key === bubble);
  const select = (key: string) => {
    setBubble(null);
    onSelect(key);
  };
  const openMilestone = (kind: MilestoneKind, semester: string | null) => {
    setBubble(bubble === kind ? null : kind);
    if (semester) onSelect(semester);
  };

  // A tap anywhere else on the path closes the bubble.
  return (
    <Pressable
      onPress={bubble ? () => setBubble(null) : undefined}
      accessible={false}
      onLayout={(e) => setWidth(Math.floor(e.nativeEvent.layout.width))}
      style={{ height: layout?.height ?? 280 }}
    >
      {layout ? (
        <>
          {layout.dots.map((dot, index) => (
            <View
              key={`d${index}`}
              pointerEvents="none"
              style={[
                styles.dot,
                {
                  left: dot.x - DOT / 2,
                  top: dot.y - DOT / 2,
                  backgroundColor: dot.at >= extraFrom ? late : colors.borderStrong,
                },
              ]}
            />
          ))}
          {layout.walked.map((segment, index) => (
            <Stroke key={`w${index}`} from={segment.from} to={segment.to} colour={colors.progress} />
          ))}
          {/* Stations and diamonds in the order of the path, so VoiceOver reads them as the journey runs. */}
          {[
            ...layout.stations.map((spot, index) => ({
              at: spot.at,
              station: view.stations[index],
              spot,
              milestone: undefined,
            })),
            ...layout.diamonds.map((spot) => ({
              at: spot.at,
              station: undefined,
              spot,
              milestone: view.milestones.find((m) => m.kind === spot.key),
            })),
          ]
            .sort((a, b) => a.at - b.at)
            .map(({ station, spot, milestone }) => {
              if (station)
                return (
                  <Station
                    key={station.key}
                    station={station}
                    at={spot}
                    selected={selected === station.key}
                    onPress={() => select(station.key)}
                  />
                );
              if (!milestone) return null;
              return (
                <Pressable
                  key={milestone.kind}
                  onPress={() => openMilestone(milestone.kind, milestone.semester)}
                  accessibilityRole="button"
                  accessibilityLabel={`${milestone.title}, ${spokenDetail(milestone)}`}
                  style={[styles.diamondHit, { left: spot.x - 22, top: spot.y - 22 }]}
                >
                  <Diamond state={milestone.state} open={bubble === milestone.kind} />
                </Pressable>
              );
            })}
          <Goal
            at={layout.goal}
            reached={view.goal.reached}
            late={view.goal.late}
            label={view.goal.accessibilityLabel}
          />
          {layout.pin ? <Pin at={layout.pin} pill={layout.pin.pill} width={layout.width} /> : null}
          {layout.stations.map((spot, index) => {
            const station = view.stations[index];
            return station ? (
              <Label
                key={`l${station.key}`}
                box={spot.label}
                lines={station.lines}
                tone={station.extra ? "warn" : selected === station.key ? "accentText" : "text"}
                onPress={() => select(station.key)}
              />
            ) : null;
          })}
          <Label
            box={layout.goal.label}
            lines={view.goal.lines}
            tone={view.goal.late ? "warn" : view.goal.reached ? "good" : "accentText"}
          />
          {layout.diamonds.map((spot) => {
            const milestone = view.milestones.find((m) => m.kind === spot.key);
            if (!milestone || !spot.label) return null;
            const { label } = spot;
            const tone = DIAMOND_TONE[milestone.state];
            // A name in the lane over the rings hangs on a hairline from its diamond's top corner, so it reads as the diamond's.
            const from = label.top + label.height - 1;
            return (
              <Fragment key={`t${spot.key}`}>
                {label.leader ? (
                  <View
                    pointerEvents="none"
                    style={[
                      styles.leader,
                      {
                        left: spot.x - 0.5,
                        top: from,
                        height: Math.max(0, spot.y - 8 - from),
                        backgroundColor: colors[tone],
                      },
                    ]}
                  />
                ) : null}
                <Pressable
                  onPress={() => openMilestone(milestone.kind, milestone.semester)}
                  accessible={false}
                  importantForAccessibility="no-hide-descendants"
                  accessibilityElementsHidden
                  style={[
                    styles.abs,
                    { left: label.left, top: label.top, width: label.width, alignItems: ALIGN[label.align] },
                  ]}
                >
                  <Txt variant="small" tone={tone} numberOfLines={1}>
                    {milestone.label}
                  </Txt>
                </Pressable>
              </Fragment>
            );
          })}
          {opened && openedSpot ? (
            <Pressable
              onPress={() => setBubble(null)}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={[
                styles.bubble,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.borderStrong,
                  width: Math.min(240, layout.width),
                  left: Math.max(0, Math.min(layout.width - Math.min(240, layout.width), openedSpot.x - 120)),
                },
                openedSpot.y > 70 ? { bottom: layout.height - openedSpot.y + 14 } : { top: openedSpot.y + 14 },
              ]}
            >
              <Txt variant="label" tone="text">
                {opened.title}
              </Txt>
              <Txt variant="small" tone="muted">
                {spokenDetail(opened)}
              </Txt>
            </Pressable>
          ) : null}
        </>
      ) : null}
    </Pressable>
  );
}

const ALIGN = { left: "flex-start", center: "center", right: "flex-end" } as const;
const DIAMOND_TONE = {
  done: "good",
  open: "accentText",
  missed: "bad",
  unentered: "muted",
  option: "muted",
  passed: "muted",
} as const;

const styles = StyleSheet.create({
  abs: { position: "absolute" },
  leader: { position: "absolute", width: 1 },
  dot: { position: "absolute", width: DOT, height: DOT, borderRadius: DOT / 2 },
  diamondHit: { position: "absolute", width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  bubble: {
    position: "absolute",
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: RADIUS.control,
    paddingHorizontal: 10,
    paddingVertical: 6,
    gap: 2,
  },
});
