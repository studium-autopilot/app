import { daysBetween, lastDay, type IsoDate } from "@studium-autopilot/core";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import type { FolderRow } from "../../state/documents";
import { useActions } from "../../state/store";
import { AreaHead } from "../../ui/AreaHead";
import { DenseRow, leadStacks, leadTextStart } from "../../ui/DenseRow";
import { useKindColour } from "../../ui/EventChip";
import { distance, joinParts, partRuns, time, timeRange } from "../../ui/format";
import { Icon } from "../../ui/Icon";
import { ICON } from "../../ui/iconSize";
import { withCourseLanguage } from "../../ui/courseLanguage";
import { COURSE_KIND_LABEL, eventKindOf, type DateKind } from "../../ui/labels";
import { RowGroup } from "../../ui/RowGroup";
import { Txt } from "../../ui/Text";
import { RADIUS, SPACE } from "../../ui/theme";
import { useLayout } from "../../ui/useLayout";
import { sessionSlotParts, unofficialLabel } from "../../ui/unofficial";
import { useTheme } from "../../ui/useTheme";
import { sessionParams } from "../dates/sessionRoute";
import { sessionFolderOf } from "./leadSession";
import { runsNow } from "./runsNow";
import { folderMeta, folderPills, looseTitle, sessionTitle } from "../documents/folderText";
import { openFolder } from "../documents/openFolder";
import { eventHref, eventTitle, eventWhen } from "../model/events";
import type { AgendaItem } from "./studyModel";

interface AgendaRow {
  key: string;
  kind: DateKind;
  date: { date: IsoDate; color: string };
  title: string;
  meta: string;
  /** Under the meta: what the cohort's chat says of the session, bound to the value it changes ("inoffiziell: ab 08:30"). */
  chat?: string;
  /** Under the meta: the ILIAS session a timetable session stands for ("In ILIAS: Session 6: …"), as its sheet names it. */
  note?: string;
  /** That session's folder in the module's Unterlagen, where the lead card leads into it (`WayIn`). */
  folder?: FolderRow;
  onPress: () => void;
}

/**
 * A row of "Als Nächstes" as Heute's dates: the day as a block in its kind's colour, then the title and what follows the date
 * ("morgen · 12:00–14:00 · Hörsaal 25"); an event over several days keeps its range in the meta line. A session the ILIAS
 * calendar has too names it under that, as Heute's session sheet does: the row stands for both (`moduleAgenda`).
 */
function agendaRow(item: AgendaItem, today: IsoDate, minute: number, colourOf: (kind: DateKind) => string, folders: readonly FolderRow[]): AgendaRow {
  if (item.kind === "event") {
    const { event } = item;
    const oneDay = lastDay(event) === event.start;
    const kind = eventKindOf(event);
    return {
      key: event.id,
      kind,
      date: { date: event.start, color: colourOf(kind) },
      title: eventTitle(event),
      meta: oneDay ? joinParts(distance(event.start, today), timeRange(event.startMinute, event.endMinute)) : eventWhen(event, today),
      onPress: () => router.push(eventHref(event.id)),
    };
  }
  const { series, session } = item;
  const group = series.group && series.kind !== "lecture" && `Gruppe ${series.group.replace(/^Gruppe\s*/i, "")}`;
  const said = unofficialLabel(session.unofficial);
  const folder = sessionFolderOf(item, folders);
  return {
    key: `${series.id}${session.date}`,
    kind: "uni",
    date: { date: session.date, color: colourOf("uni") },
    // A course of no known kind by its own name ("Data Science Lab"), not "Lehrveranstaltung" (Philip's photo, 12.11.).
    title: joinParts(withCourseLanguage(series.kind === "other" && series.title ? series.title : COURSE_KIND_LABEL[series.kind], series.language), group),
    // A class that has begun says how long it still runs: "heute · 08:15–09:45" at 09:00 left that to reckoning (round 2).
    meta: runsNow(session.date, session.startMinute, session.endMinute, today, minute)
      ? joinParts(`läuft bis ${time(session.endMinute)}`, session.room)
      : joinParts(distance(session.date, today), sessionSlotParts(session)),
    // Under the official slot, as the session sheet's rows: ahead of the meta, "inoffiziell: Kupferbau, Hörsaal 21 · morgen ·
    // 14:15–15:45 · Kupferbau, Hörsaal 25" named the chat's room before the official one it stands for (review 18.11.).
    ...(said ? { chat: said } : {}),
    ...(item.ilias ? { note: `In ILIAS: ${item.ilias}` } : {}),
    ...(folder ? { folder } : {}),
    onPress: () => router.push({ pathname: "/sitzung", params: sessionParams(session) }),
  };
}

/** Under the row's meta, in its size: the chat's word in the information colour, the ILIAS note muted (none where `WayIn` says it). */
function noteLine(row: AgendaRow, wayIn = false) {
  const note = wayIn ? undefined : row.note;
  if (!row.chat && !note) return undefined;
  return (
    <>
      {row.chat ? (
        <Txt variant="meta" tone="info">
          {row.chat}
        </Txt>
      ) : null}
      {note ? (
        <Txt variant="meta" tone="muted">
          {note}
        </Txt>
      ) : null}
    </>
  );
}

/**
 * The lead card's way into the Unterlagen (module page redesign, 30.11.): the ILIAS session the next class stands for, as its
 * folder's row says it ("Sitzung 6 · Optimierung univariater Funktionen", "1 neu · 1 Unterlage"), in a quiet box under the
 * card's text that opens the folder, so what is next leads to what to read for it. It sees the folder when it is new.
 */
function WayIn({ folder, today }: { folder: FolderRow; today: IsoDate }) {
  const { colors } = useTheme();
  const layout = useLayout();
  const { fontScale } = useWindowDimensions();
  const { markChangesSeen } = useActions();
  // In the card's text column, a step in, "Sitzung 6 · Optimierung" as one unit broke inside the word from ×1 at 320 pt (fit
  // sweep of Überblick, 06.12.): it may break after its "·" (`looseTitle`).
  const title = folder.session ? looseTitle(sessionTitle(folder.session, today)) : folder.title;
  const pills = joinParts(...folderPills(folder).map((pill) => pill.label));
  const meta = folderMeta(folder);
  const [fresh, rest] = partRuns([pills, meta]);
  return (
    <Pressable
      onPress={() => {
        if (folder.change) void markChangesSeen([folder.change.id]);
        openFolder(folder);
      }}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${joinParts(pills, meta)}, Unterlagen öffnen`}
      style={({ pressed }) => [
        styles.wayIn,
        { marginLeft: leadTextStart(layout.pad, fontScale, leadStacks(layout)), marginRight: layout.pad, backgroundColor: pressed ? colors.border : colors.surface2 },
      ]}
    >
      <Icon name="folder" size={ICON.row} color={colors.muted} />
      <View style={styles.flex}>
        <Txt variant="meta" tone="text" style={styles.strong}>
          {title}
        </Txt>
        <Txt variant="meta" tone="muted" tabular>
          {fresh ? (
            <Txt variant="meta" tone="info" style={styles.strong}>
              {fresh}
            </Txt>
          ) : null}
          {rest}
        </Txt>
      </View>
      <Icon name="chevron.right" size={ICON.chevron} color={colors.faint} weight="semibold" />
    </Pressable>
  );
}

/** Within this many days a deadline or an exam waits for the student: its card is tinted, as Heute's tile for it is. */
const URGENT_DAYS = 7;

/**
 * The page's one next thing in a card of its own (review 13.11.: three equal rows left it to reading): the lead row
 * (`DenseRow lead`) with a 4 pt edge in its kind's colour; a deadline or an exam within a week tinted in it and framed, as
 * Heute's tile for the next deadline is, its date block then on the card's fill. Dark tints a deadline in a lifted slate
 * (`WARN_FILL`), so it takes a stronger step there: at the soft one it stood 1.2 : 1 from the cards under it, at the chip's
 * with a heavier frame it outshone the header (reviews 13.11.).
 */
function NextCard({ row, today }: { row: AgendaRow; today: IsoDate }) {
  const theme = useTheme();
  const { colors } = theme;
  const days = daysBetween(today, row.date.date);
  const urgent = (row.kind === "deadline" || row.kind === "exam") && days >= 0 && days <= URGENT_DAYS;
  const colour = row.date.color;
  const fill = theme.tint(colour, theme.scheme === "dark" ? "outlined" : "soft", colors.card);
  return (
    <View
      style={[
        styles.card,
        urgent
          ? { backgroundColor: fill, borderColor: colour, borderWidth: 1 }
          : { backgroundColor: colors.card, borderColor: colors.frame, borderWidth: StyleSheet.hairlineWidth },
      ]}
    >
      <DenseRow
        lead
        date={urgent ? { ...row.date, fill: colors.card } : row.date}
        title={row.title}
        meta={row.meta}
        below={noteLine(row, Boolean(row.folder))}
        end={{ kind: "chevron" }}
        onPress={row.onPress}
      />
      {row.folder ? <WayIn folder={row.folder} today={today} /> : null}
      <View style={[styles.edge, { backgroundColor: urgent ? colour : theme.edgeColour(colour) }]} />
    </View>
  );
}

/**
 * What happens next in the module, the module page's "now" (Philip, 13.11.: "Es ist immer noch nicht genug Hierarchie da"): "Als
 * Nächstes", its first date the page's one next thing (`NextCard`), leading into that session's Unterlagen where ILIAS has it
 * (`WayIn`), the others under it, and as that card's last row this week's row of the course's week plan (`week`: "Diese
 * Woche", which names the topic and the sheets to work on; under a label in a card of its own it was the area's third
 * container and its quietest, round 3). Nothing without dates and week plan.
 */
export function ModuleNext({ agenda, today, minute, folders, week = null }: { agenda: readonly AgendaItem[]; today: IsoDate; minute: number; folders: readonly FolderRow[]; week?: ReactNode }) {
  const kindColour = useKindColour();
  const { stack } = useLayout();
  if (!agenda.length && !week) return null;
  const [first, ...rest] = agenda.map((item) => agendaRow(item, today, minute, kindColour, folders));
  return (
    <View style={{ gap: stack }}>
      <AreaHead>Als Nächstes</AreaHead>
      {first ? <NextCard row={first} today={today} /> : null}
      {rest.length || week ? (
        <RowGroup>
          {rest.map((row) => (
            <DenseRow key={row.key} date={row.date} title={row.title} meta={row.meta} below={noteLine(row)} end={{ kind: "chevron" }} onPress={row.onPress} />
          ))}
          {week}
        </RowGroup>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: RADIUS.card, overflow: "hidden", marginBottom: SPACE.xs },
  edge: { position: "absolute", left: 0, top: 0, bottom: 0, width: 4 },
  wayIn: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACE.m,
    minHeight: 44,
    paddingVertical: SPACE.s,
    paddingHorizontal: SPACE.m,
    marginTop: -SPACE.xs,
    marginBottom: SPACE.m,
    borderRadius: RADIUS.control,
  },
  flex: { flex: 1, minWidth: 0 },
  strong: { fontWeight: "600" },
});
