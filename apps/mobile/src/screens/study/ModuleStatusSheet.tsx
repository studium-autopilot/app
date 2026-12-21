import { catalogModule, nextSemester, stateOf } from "@studium-autopilot/core";
import { useLocalSearchParams } from "expo-router";
import { useMemo } from "react";
import { useSnapshotSelector } from "../../state/store";
import { EmptyState, SheetScreen } from "../../ui";
import { moduleLabel } from "../model/modules";
import { useNow } from "../model/useNow";
import { ModuleStatusEditor } from "./ModuleStatusEditor";
import { timelineOf } from "./studyModel";

/**
 * A module's own settings, from the Status cell on its page (Philip, 12.11.: the menus stood as a list in the middle of the page
 * and repeated the status at its top): Status with the grade, Geplant für, Zählt in, Zusatzleistung, Versuch and Prüfung, each
 * saved as it changes. Titled by the module, as the page that opens it.
 */
export function ModuleStatusSheet() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const study = useSnapshotSelector((s) => s.study);
  const { today } = useNow();
  const timeline = useMemo(() => timelineOf(study, today), [study, today]);
  const module = code ? catalogModule(study.catalog, code) : undefined;
  if (!module) {
    return (
      <SheetScreen title="Status">
        <EmptyState text="Dieses Modul steht nicht im Katalog." />
      </SheetScreen>
    );
  }
  const semesters = timeline.semesters.filter((s) => s.studySemester !== null).map((s) => s.semester.name);
  const next = nextSemester(timeline.current.semester.name);
  if (!semesters.includes(next)) semesters.push(next);
  return (
    <SheetScreen title={moduleLabel(study.catalog, module.code)} keyboard>
      <ModuleStatusEditor
        module={module}
        state={stateOf(study.modules, module.code)}
        catalog={study.catalog}
        track={study.profile.track}
        semesters={semesters}
      />
    </SheetScreen>
  );
}
