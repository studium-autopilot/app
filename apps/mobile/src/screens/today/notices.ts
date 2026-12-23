/**
 * Heute's notices: Änderungen and Neue Unterlagen as rows, each opening its page. On an iPhone under "Als Nächstes" and in iPad
 * portrait under the lists a notice shows only while it counts something. Beside the week in iPad landscape both rows always
 * stand in their card at the column's foot (`always`), a zero one muted ("Keine Änderungen", the words of the pages themselves):
 * the card is as tall with two, one or no notices, so the lists' card above it keeps its height whatever the data (without them
 * it ended 45 pt lower, and the row beside ≡ stood empty, review 17.11.).
 */
import type { IsoDate, SessionChangeGroup } from "@studium-autopilot/core";
import { count } from "../../ui/text";
import { changesLine } from "./changeText";
import type { MissingData } from "./dataState";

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
  /** Never loaded yet (`missingData`), or, without the Uni-Login, never to come: a zero row then says so instead of "Keine". */
  missing: Pick<MissingData, "timetable" | "ilias"> & { login: boolean };
}): NoticeRow[] {
  const { groups, ilias, newDocuments, always, missing } = input;
  const rows: NoticeRow[] = [];
  if (groups.length || ilias)
    rows.push({
      kind: "changes",
      ...changesLine(groups, ilias, input.today),
      none: false,
      timetable: groups.length > 0,
    });
  else if (always) {
    const unknown = missing.timetable || missing.ilias;
    rows.push({
      kind: "changes",
      title: unknown ? "Änderungen" : "Keine Änderungen",
      meta: unknown ? "noch nicht geladen" : missing.login ? "Stundenplan und ILIAS" : "im Stundenplan",
      none: true,
      timetable: false,
      ...(unknown || !missing.login ? {} : { label: "Keine Änderungen im Stundenplan und in ILIAS" }),
    });
  }
  if (newDocuments)
    rows.push({
      kind: "documents",
      title: count(newDocuments, "neue Unterlage", "neue Unterlagen"),
      none: false,
      timetable: false,
    });
  else if (always)
    rows.push({
      kind: "documents",
      ...(missing.ilias
        ? { title: "Neue Unterlagen", meta: "noch nicht geladen" }
        : !missing.login
          ? { title: "Neue Unterlagen", meta: "nur mit Uni-Login" }
          : { title: "Keine neuen Unterlagen" }),
      none: true,
      timetable: false,
    });
  return rows;
}
