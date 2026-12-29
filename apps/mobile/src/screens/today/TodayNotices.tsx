import { router } from "expo-router";
import type { ReactElement } from "react";
import { DenseRow, RowGroup, useTheme } from "../../ui";
import { noticeRows } from "./notices";

/**
 * What changed in the timetable and in ILIAS since the student last looked (feature 27), one line opening Änderungen, and new
 * documents opening Unterlagen › Neu. Under the lists a notice stands only while it counts something; beside the week both
 * always do, a zero one muted, so the lists' card above them keeps one height whatever the data (`noticeRows`).
 */
export function TodayNotices({
  first = [],
  ...props
}: Parameters<typeof noticeRows>[0] & {
  /** Rows before the notices: the student's boards (`useBoardRows`). */
  first?: readonly ReactElement[];
}) {
  const theme = useTheme();
  const rows = noticeRows(props).map((row) => (
    <DenseRow
      key={row.kind}
      title={row.title}
      meta={row.meta}
      dimmed={row.none}
      block={
        row.kind === "documents"
          ? { symbol: "doc.badge.plus", color: row.none ? theme.colors.muted : theme.categories.documents }
          : row.timetable
            ? { symbol: "calendar.badge.exclamationmark", color: theme.colors.warn }
            : { symbol: "clock.arrow.circlepath", color: theme.colors.muted }
      }
      end={{ kind: "chevron" }}
      onPress={() => router.push(row.kind === "changes" ? "/aenderungen" : "/unterlagen/neu")}
      accessibilityLabel={row.label}
    />
  ));
  const all = [...first, ...rows];
  return all.length ? <RowGroup>{all}</RowGroup> : null;
}
