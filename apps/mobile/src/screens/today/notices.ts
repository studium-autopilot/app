/**
 * Heute's notices: Änderungen and Neue Unterlagen as rows, each opening its page. Under the lists (iPhone, iPad portrait) a
 * notice shows only while it counts something. Beside the week in iPad landscape both rows always stand in their card at the
 * column's foot (`always`), a zero one muted ("Keine Änderungen", the words of the pages themselves): the card is as tall with
 * two, one or no notices, so the lists' card above it keeps its height whatever the data (without them it ended 45 pt lower,
 * and the row beside ≡ stood empty, review 17.11.).
 */
import type { IsoDate, SessionChangeGroup } from "@studium-autopilot/core";
import { count } from "../../ui/text";
import { changesLine } from "./changeText";

export interface NoticeRow {
  kind: "changes" | "documents";
  title: string;
  meta?: string;
  /** Counts nothing: a muted row that still opens its page. */
  none: boolean;
  /** A session changed: the row leads in `warn`. */
  timetable: boolean;
  /** What VoiceOver reads where the row's words alone say less. */
  label?: string;
}

/**
 * The rows in their order. A zero row of changes keeps a meta line, what is watched ("Stundenplan und ILIAS"), so it is as tall
 * as a counted one, whose meta says where the changes are.
 */
export function noticeRows(input: {
  groups: readonly SessionChangeGroup[];
  ilias: number;
  newDocuments: number;
  today: IsoDate;
  always: boolean;
}): NoticeRow[] {
  const { groups, ilias, newDocuments, always } = input;
  const rows: NoticeRow[] = [];
  if (groups.length || ilias)
    rows.push({
      kind: "changes",
      ...changesLine(groups, ilias, input.today),
      none: false,
      timetable: groups.length > 0,
    });
  else if (always) {
    rows.push({
      kind: "changes",
      title: "Keine Änderungen",
      meta: "Stundenplan und ILIAS",
      none: true,
      timetable: false,
      label: "Keine Änderungen im Stundenplan und in ILIAS",
    });
  }
  if (newDocuments)
    rows.push({
      kind: "documents",
      title: count(newDocuments, "neue Unterlage", "neue Unterlagen"),
      none: false,
      timetable: false,
    });
  else if (always) rows.push({ kind: "documents", title: "Keine neuen Unterlagen", none: true, timetable: false });
  return rows;
}
