import { useActions, useSnapshot } from "../../state/store";
import { joinParts } from "../../ui/format";
import { withCourseLanguage } from "../../ui/courseLanguage";
import { COURSE_KIND_LABEL } from "../../ui/labels";
import { RowGroup } from "../../ui/RowGroup";
import { groupLabel } from "../dates/groups";
import { SettingRow } from "./SettingRow";
import { SourcesContent } from "./SourcesSheet";

/**
 * Quellen und Interessen: what shows in Termine and the week. The topics and the groups to follow in full (`SourcesContent`),
 * then the courses hidden from the week, each with "Einblenden"; while none is hidden the group says "Keine", greyed, so the place
 * where a hidden course comes back is known before one is hidden.
 */
export function SourcesSettings() {
  const { timetable } = useSnapshot();
  const actions = useActions();
  const hidden = timetable.series.filter((s) => timetable.hiddenSeries?.has(s.id));
  return (
    <>
      <SourcesContent />
      <RowGroup label="Ausgeblendete Lehrveranstaltungen">
        {hidden.length ? (
          hidden.map((series) => (
            <SettingRow
              key={series.id}
              symbol="eye.slash"
              title={[series.moduleCode, series.title].filter(Boolean).join(" ")}
              detail={joinParts(withCourseLanguage(COURSE_KIND_LABEL[series.kind], series.language), groupLabel(series.group))}
              state="Einblenden"
              tone="accent"
              active={false}
              onPress={() => void actions.setSeriesHidden(series.id, false)}
              chevron={false}
            />
          ))
        ) : (
          // Nothing to show again: greyed, as a row nothing can be done with (Philip, 18.11.).
          <SettingRow symbol="eye.slash" title="Keine" active={false} disabled />
        )}
      </RowGroup>
    </>
  );
}
