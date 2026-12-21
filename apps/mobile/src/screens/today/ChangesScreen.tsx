import { changeGroups, type SessionChange } from "@studium-autopilot/core";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useRef } from "react";
import type { ChangeEntry } from "../../state/documents";
import { shallowEqual, useActions, useSnapshotSelector } from "../../state/store";
import { DenseRow, EmptyState, RowGroup, Screen, useTheme } from "../../ui";
import { ChangeList } from "../documents/ChangeList";
import { openFolder } from "../documents/openFolder";
import { folderTitle } from "../documents/folderText";
import { moduleLabel } from "../model/modules";
import { useNow } from "../model/useNow";
import { changeMeta, changeState } from "./changeText";

/**
 * Änderungen (from Heute's line): what changed in the timetable since the student last looked, a row per course and change, each
 * opening its session; then what teachers edited or added in ILIAS, by module, as the module page's "Neu und geändert" has it.
 * The timetable's rows are seen once the student leaves the page; until the page closes they stay, so nothing vanishes while it
 * is read or while a session is open on top. ILIAS's are seen as there: an edit when expanded, something new when opened.
 */
export function ChangesScreen() {
  const { timetableChanges, timetable, documents, study } = useSnapshotSelector(
    (s) => ({ timetableChanges: s.timetableChanges, timetable: s.timetable, documents: s.documents, study: s.study }),
    shallowEqual,
  );
  const { markTimetableChangesSeen } = useActions().study;
  const { today } = useNow();
  const { colors } = useTheme();
  // What this visit marked seen stays shown until the page closes; a change a refresh undid meanwhile goes.
  const shown = useRef(timetableChanges);
  shown.current = timetableChanges;
  const seen = useRef(new Map<string, SessionChange>());
  useFocusEffect(
    useCallback(
      () => () => {
        for (const change of shown.current) seen.current.set(change.id, change);
        if (shown.current.length) void markTimetableChangesSeen(shown.current.map((change) => change.id));
      },
      [markTimetableChangesSeen],
    ),
  );
  const current = new Set(timetableChanges.map((change) => change.id));
  const groups = changeGroups([
    ...timetableChanges,
    ...[...seen.current.values()].filter((change) => !current.has(change.id)),
  ]);
  const series = new Map(timetable.series.map((s) => [s.id, s]));
  const byModule = new Map<string, ChangeEntry[]>();
  for (const change of documents.changes)
    byModule.set(change.moduleId, [...(byModule.get(change.moduleId) ?? []), change]);
  const moduleName = (id: string) => {
    const folder = documents.modules.find((m) => m.id === id);
    if (!folder) return "Weitere";
    return folder.moduleCode ? moduleLabel(study.catalog, folder.moduleCode) : folderTitle(folder);
  };

  return (
    <Screen head={{ title: "Änderungen", back: true }}>
      {!groups.length && !byModule.size ? <EmptyState text="Keine Änderungen." /> : null}
      {groups.length ? (
        <RowGroup label="Stundenplan">
          {groups.map((group) => {
            const { first } = group;
            const course = series.get(first.seriesId);
            const title = first.moduleCode
              ? moduleLabel(study.catalog, first.moduleCode)
              : (course?.title ?? "Lehrveranstaltung");
            return (
              <DenseRow
                key={first.id}
                title={title}
                date={{
                  date: first.date,
                  color: first.kind === "added" ? colors.info : first.kind === "reinstated" ? colors.good : colors.warn,
                }}
                states={[changeState(group)]}
                meta={changeMeta(group, today)}
                end={{ kind: "chevron" }}
                onPress={() =>
                  router.push({
                    pathname: "/sitzung",
                    params: { series: first.seriesId, date: first.date, start: String(first.after.startMinute) },
                  })
                }
              />
            );
          })}
        </RowGroup>
      ) : null}
      {[...byModule].map(([id, changes]) => (
        <ChangeList key={id} label={moduleName(id)} changes={changes} files={[]} today={today} onFolder={openFolder} />
      ))}
    </Screen>
  );
}
