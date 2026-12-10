import type { IsoDate, ModuleCode } from "@studium-autopilot/core";
import { Pressable, StyleSheet, View } from "react-native";
import type { FolderRow } from "../../state/documents";
import { useActions } from "../../state/store";
import { distance, joinParts, keepParts, partRuns, shortDate } from "../../ui/format";
import { Txt } from "../../ui/Text";
import { TileGrid } from "../../ui/TileGrid";
import { RADIUS, SPACE } from "../../ui/theme";
import { useLayout } from "../../ui/useLayout";
import { contrast } from "../../ui/colour";
import { useTheme } from "../../ui/useTheme";
import { useModuleColour } from "../model/modules";
import { documentColours, type DocumentColours } from "./documentColours";
import { folderMeta, folderPills, sessionNumber, sessionPageTitle } from "./folderText";
import { sessionCells, type SessionCell } from "./sessionCells";

/** Tiles per row: six on a wide iPad, four in portrait, two on a phone. */
const COLUMNS = { wide: 6, regular: 4, compact: 2 } as const;

/** The number on a filled badge: the card's colour or the text's, whichever stands further from the fill (light: white on the module's colour; dark: the night on its bright tone). */
function onFill(fill: string, card: string, text: string): string {
  return contrast(card, fill) >= contrast(text, fill) ? card : text;
}

/**
 * A session's number in its state (`documentColours`): filled in the module's colour with files, in
 * `info`'s far step with something new, an outline once it passed without files, dashed while it is still to come.
 */
function Badge({ cell, palette }: { cell: SessionCell; palette: DocumentColours }) {
  const { colors } = useTheme();
  const number = cell.folder.session ? sessionNumber(cell.folder.session) : null;
  const fill = cell.state === "new" ? palette.news : cell.state === "files" ? palette.files : null;
  return (
    <View
      style={[
        styles.badge,
        fill ? { backgroundColor: fill } : { borderColor: palette.edge, borderWidth: 1.5, borderStyle: cell.state === "coming" ? "dashed" : "solid" },
        number ? null : styles.dot,
      ]}
    >
      {number ? (
        <Txt variant="label" tabular style={{ color: fill ? onFill(fill, colors.card, colors.text) : colors.muted }}>
          {number}
        </Txt>
      ) : null}
    </View>
  );
}

/**
 * One session as a tile: its number in its state, the day ("Mo 16.11. · heute" in this week), the topic and what it holds ("1
 * neu" in `info`, "1 Unterlage", "leer"); this week's framed in `accentText`, a coming one's frame dashed, a past one without
 * files muted. Its time is the timetable's ("Als Nächstes", the session's own page): the same slot on every tile said nothing
 * (module page declutter, 30.11.). A tap opens the session's folder and sees the folder when it is new.
 */
function SessionTile({ cell, today, palette, onPress }: { cell: SessionCell; today: IsoDate; palette: DocumentColours; onPress: () => void }) {
  const { colors } = useTheme();
  const { pad } = useLayout();
  const { folder, state, now } = cell;
  const session = folder.session;
  if (!session) return null;
  const number = sessionNumber(session);
  const title = sessionPageTitle(session, today);
  const when = joinParts(shortDate(session.date, today), now ? distance(session.date, today) : null);
  const pills = joinParts(...folderPills(folder).map((pill) => pill.label));
  const meta = folderMeta(folder);
  const [fresh, rest] = partRuns([pills, keepParts(meta)]);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[number ? `Sitzung ${number}` : null, title, when, pills, meta].filter(Boolean).join(", ")}
      style={({ pressed }) => [
        styles.tile,
        { padding: pad - SPACE.xs, backgroundColor: pressed ? colors.surface2 : colors.card },
        now
          ? { borderColor: colors.accentText, borderWidth: 2 }
          : { borderColor: state === "coming" ? colors.borderStrong : colors.frame, borderWidth: state === "coming" ? 1 : StyleSheet.hairlineWidth },
        state === "coming" && !now ? styles.dashed : null,
      ]}
    >
      <View style={styles.top}>
        <Badge cell={cell} palette={palette} />
        <Txt variant="meta" tone={now ? "accentText" : "muted"} tabular style={[styles.flex, now ? styles.strong : null]}>
          {keepParts(when)}
        </Txt>
      </View>
      <Txt variant="rowTitle" tone={state === "empty" ? "muted" : "text"} style={[styles.title, state === "new" ? null : styles.light]}>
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
    </Pressable>
  );
}

/**
 * A course's sessions as tiles in date order, all of them: the body of their page (`SessionsScreen`). Six to a row on a wide
 * iPad, four in portrait, two on a phone, half as many at the largest text sizes. On the folder's own list they took a third
 * of a phone's screen above the first folder, and today's stood there a third time (module page declutter, round 3): the list
 * names one session and the row that opens this page (`sessionShelf`).
 */
export function SessionTiles({ sessions, moduleCode, today, onFolder }: { sessions: readonly FolderRow[]; moduleCode: ModuleCode | null; today: IsoDate; onFolder: (folder: FolderRow) => void }) {
  const theme = useTheme();
  const colourOf = useModuleColour();
  const { markChangesSeen } = useActions();
  const { wide, regular } = useLayout();
  if (!sessions.length) return null;
  const palette = documentColours(theme.look, { info: theme.colors.info, module: colourOf(moduleCode), neutral: theme.colors.muted });
  return (
    <TileGrid columns={wide ? COLUMNS.wide : regular ? COLUMNS.regular : COLUMNS.compact}>
      {sessionCells(sessions, today).map((cell) => (
        <SessionTile
          key={cell.folder.id}
          cell={cell}
          today={today}
          palette={palette}
          onPress={() => {
            if (cell.folder.change) void markChangesSeen([cell.folder.change.id]);
            onFolder(cell.folder);
          }}
        />
      ))}
    </TileGrid>
  );
}

const styles = StyleSheet.create({
  tile: { flex: 1, borderRadius: RADIUS.card, gap: SPACE.xs },
  dashed: { borderStyle: "dashed" },
  top: { flexDirection: "row", alignItems: "center", gap: SPACE.s },
  badge: { minWidth: 22, minHeight: 22, paddingHorizontal: 5, borderRadius: RADIUS.chip, alignItems: "center", justifyContent: "center" },
  dot: { minWidth: 12, width: 12, minHeight: 12, height: 12, paddingHorizontal: 0 },
  flex: { flex: 1 },
  strong: { fontWeight: "600" },
  title: { fontSize: 15, lineHeight: 20 },
  light: { fontWeight: "400" },
});
