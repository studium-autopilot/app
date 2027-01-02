import { profileInCatalog, studySemesterNumber, semesterOfDate } from "@studium-autopilot/core";
import type { SFSymbol } from "expo-symbols";
import type { ReactNode } from "react";
import { StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from "react-native";
import { useSnapshotSelector } from "../../state/store";
import { Icon, ICON, longDay, RADIUS, SPACE, Txt, typedGrade, useTheme } from "../../ui";
import { planElsewhere } from "../model/planElsewhere";
import { useNow } from "../model/useNow";
import type { Flow } from "./flow";
import { onboardingGroups } from "./onboardingSteps";
import { planOf } from "./planModel";

/** A piece of the app on the stage: its card, with the label its page gives it. */
export function StageCard({
  label,
  end,
  style,
  children,
}: {
  label?: string | undefined;
  end?: string | undefined;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: colors.card }, style]}>
      {label ? (
        <View style={styles.head}>
          <Txt variant="label" tone="muted" hyphens={false} style={styles.grow}>
            {label}
          </Txt>
          {end ? (
            <Txt variant="label" tone="muted" tabular>
              {end}
            </Txt>
          ) : null}
        </View>
      ) : null}
      {children}
    </View>
  );
}

export function Line({
  symbol,
  title,
  meta,
  open = false,
}: {
  symbol: SFSymbol;
  title: string;
  meta?: string;
  open?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.line}>
      <View
        style={[
          styles.disc,
          open
            ? { borderColor: colors.borderStrong, borderWidth: 1, borderStyle: "dashed" }
            : { backgroundColor: colors.surface2 },
        ]}
      >
        <Icon name={symbol} size={ICON.symbol} color={open ? colors.muted : colors.accentText} />
      </View>
      <View style={styles.grow}>
        <Txt variant="denseTitle">{title}</Txt>
        {meta ? (
          <Txt variant="small" tone="muted">
            {meta}
          </Txt>
        ) : null}
      </View>
    </View>
  );
}

/** `fill`: the card takes the height its place on the stage has; else its content's. */
interface PieceProps {
  fill?: boolean;
}

/** Heute's head as it will greet the student, following the fields as they type. */
export function GreetingCard({ flow, fill = false }: PieceProps & { flow: Flow }) {
  const { today } = useNow();
  const grades = useSnapshotSelector((s) => s.study.catalog.grades);
  const { firstName, targetGrade } = flow.draft;
  const name = firstName.trim();
  return (
    <StageCard style={[styles.middle, fill ? styles.fill : null]}>
      <Txt variant="meta" tone="muted">
        {longDay(today)}
      </Txt>
      <Txt variant="display">{name ? `Guten Tag, ${name}` : "Guten Tag"}</Txt>
      {flow.withGrade ? (
        <View style={styles.line}>
          <Txt variant="body" tone="muted" style={styles.grow}>
            Deine Zielnote
          </Txt>
          <Txt variant="metric">{targetGrade === null ? "–" : typedGrade(targetGrade, grades)}</Txt>
        </View>
      ) : null}
    </StageCard>
  );
}

/** Whose dates will stand in Termine. */
export function InterestsCard({ fill = false }: PieceProps) {
  const interests = useSnapshotSelector((s) => s.interests);
  const names = onboardingGroups(interests.groups, interests.departments)
    .filter((group) => interests.followedGroups.has(group.id))
    .map((group) => group.name);
  return (
    <StageCard label="In deinen Terminen" style={fill ? styles.fill : null}>
      <Line symbol="calendar" title="Fristen und Prüfungen" meta="immer dabei" />
      {names.slice(-2).map((name) => (
        <Line key={name} symbol="person.2" title={name} />
      ))}
      {names.length > 2 ? (
        <Txt variant="small" tone="muted">
          {`und ${names.length - 2} weitere`}
        </Txt>
      ) : null}
      {names.length === 0 ? <Line symbol="plus" title="Termine deiner Gruppen" open /> : null}
    </StageCard>
  );
}

/** Android's folder, with the first modules of the student's semester as its folders. */
export function FolderCard({ flow, fill = false }: PieceProps & { flow: Flow }) {
  const study = useSnapshotSelector((s) => s.study);
  const { today } = useNow();
  const { studyStart, track, folder } = flow.draft;
  const n = studySemesterNumber({ ...study.profile, studyStart, leaveSemesters: [] }, today, semesterOfDate(today));
  // Where the study start decides the plan, nobody was asked for the track: the one that start has, as `PlanCard`.
  const plan = planOf(study, profileInCatalog(study.catalog, { ...study.profile, studyStart, track }).track) ?? [];
  const named = (column: (typeof plan)[number]) => column.blocks.filter((block) => block.code !== null && !block.open);
  // The semester the student is in; where its modules wait for the Variante, the plan's first.
  const here = plan.find((column) => column.n === (n ?? 1));
  const semester = here && named(here).length ? here : plan[0];
  const modules = semester ? named(semester).slice(0, 2) : [];
  return (
    <StageCard label={folder || "Auf diesem Gerät"} style={fill ? styles.fill : null}>
      <Line symbol="folder" title="Studium Autopilot" />
      <View style={styles.inside}>
        {modules.map((block) => (
          <Line key={block.key} symbol="folder" title={`${block.code} ${block.name}`} />
        ))}
      </View>
    </StageCard>
  );
}

interface Mark {
  symbol: SFSymbol;
  what: string;
  from?: string;
}

const BRINGS: readonly Required<Mark>[] = [
  { symbol: "calendar", what: "Stundenplan", from: "aus Alma" },
  { symbol: "folder", what: "Unterlagen", from: "aus ILIAS" },
  { symbol: "envelope", what: "Postfach", from: "der Uni" },
];

/** What a student has whose programme the app doesn't know, as `MissingProgramme` names it. */
const WITHOUT_PROGRAMME: readonly Mark[] = [
  { symbol: "folder", what: "Unterlagen" },
  { symbol: "calendar", what: "Termine" },
  { symbol: "rectangle.stack", what: "Karteikarten" },
  { symbol: "envelope", what: "Postfach" },
];

/** What the app brings, side by side: each its symbol and its name. */
export function Marks({ marks = WITHOUT_PROGRAMME }: { marks?: readonly Mark[] }) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  // Four names side by side need a phone's width at the default text size; larger, they stand two by two.
  const rows = marks.length > 3 && fontScale > 1.15 ? [marks.slice(0, 2), marks.slice(2)] : [marks];
  return (
    <View style={styles.markRows}>
      {rows.map((row, i) => (
        <View key={i} style={styles.marks}>
          {row.map(({ symbol, what, from }) => (
            <View key={what} style={styles.mark}>
              <View style={[styles.disc, { backgroundColor: colors.surface2 }]}>
                <Icon name={symbol} size={ICON.symbol} color={colors.accentText} />
              </View>
              <Txt variant="denseTitle" center fit={0.7} hyphens={false}>
                {what}
              </Txt>
              {from ? (
                <Txt variant="small" tone="muted" center>
                  {from}
                </Txt>
              ) : null}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

/** The same four across an iPad's whole card, where the plan would be. */
export function MarkTiles() {
  const { colors } = useTheme();
  return (
    <View style={styles.tiles}>
      {[WITHOUT_PROGRAMME.slice(0, 2), WITHOUT_PROGRAMME.slice(2)].map((row, i) => (
        <View key={i} style={styles.tileRow}>
          {row.map(({ symbol, what }) => (
            <View key={what} style={[styles.tile, { backgroundColor: colors.surface2 }]}>
              <Icon name={symbol} size={ICON.check} color={colors.accentText} />
              <Txt variant="rowTitle">{what}</Txt>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

/** Under this width, counted at the default text size, "Stundenplan", "Unterlagen" and "Postfach" don't fit side by side. */
const THREE_NAMES = 290;

/** What the Uni-Login brings, by name and source, over the outline of the week it fills. */
export function LoginCard({ fill = false }: PieceProps) {
  // Medicine's timetable isn't Alma's and Pharmazie's files are in Moodle: the login wouldn't bring them.
  const elsewhere = useSnapshotSelector((s) => planElsewhere(s.study.catalog).timetable !== undefined);
  const files = useSnapshotSelector((s) => planElsewhere(s.study.catalog).documents === undefined);
  const brings = BRINGS.filter(({ symbol }) => (symbol === "calendar" ? !elsewhere : symbol !== "folder" || files));
  const { colors } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const slots = [[0, 1], [1], [0], [0, 1], []];
  if (width / fontScale < THREE_NAMES)
    return (
      <StageCard label="Kommt mit deinem Uni-Login" style={fill ? styles.fill : null}>
        {brings.map(({ symbol, what, from }) => (
          <Line key={what} symbol={symbol} title={what} meta={from} />
        ))}
      </StageCard>
    );
  return (
    <StageCard label="Kommt mit deinem Uni-Login" style={fill ? styles.fill : null}>
      <Marks marks={brings} />
      {elsewhere ? null : (
        <View style={styles.week} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {["Mo", "Di", "Mi", "Do", "Fr"].map((day, i) => (
            <View key={day} style={styles.day}>
              <Txt variant="small" tone="muted" center>
                {day}
              </Txt>
              {[0, 1].map((slot) => (
                <View
                  key={slot}
                  style={[styles.slot, slots[i]?.includes(slot) ? { backgroundColor: colors.surface2 } : null]}
                />
              ))}
            </View>
          ))}
        </View>
      )}
    </StageCard>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: RADIUS.flashcard, padding: SPACE.m, gap: SPACE.s },
  head: { flexDirection: "row", gap: SPACE.m },
  grow: { flex: 1, minWidth: 0 },
  line: { flexDirection: "row", alignItems: "center", gap: SPACE.s },
  disc: { width: 28, height: 28, borderRadius: RADIUS.pill, alignItems: "center", justifyContent: "center" },
  inside: { paddingLeft: SPACE.xl, gap: SPACE.s },
  week: { flexDirection: "row", gap: SPACE.xs },
  day: { flex: 1, gap: SPACE.xs },
  slot: { height: 16, borderRadius: RADIUS.box },
  markRows: { gap: SPACE.s },
  marks: { flexDirection: "row", gap: SPACE.s },
  mark: { flex: 1, minWidth: 0, alignItems: "center", gap: SPACE.xs },
  middle: { justifyContent: "center" },
  fill: { flex: 1, justifyContent: "center", overflow: "hidden" },
  tiles: { flex: 1, gap: SPACE.s },
  tileRow: { flex: 1, flexDirection: "row", gap: SPACE.s },
  tile: { flex: 1, borderRadius: RADIUS.box, alignItems: "center", justifyContent: "center", gap: SPACE.s },
});
