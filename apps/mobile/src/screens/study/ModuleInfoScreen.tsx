import { catalogModule, semesterModules, stateOf, type ModuleCode } from "@studium-autopilot/core";
import { useLocalSearchParams } from "expo-router";
import { shallowEqual, useSnapshotSelector } from "../../state/store";
import { EmptyState, Screen } from "../../ui";
import { moduleLabel } from "../model/modules";
import { useNow } from "../model/useNow";
import { ModuleLine } from "../shared/ModuleLine";
import { ModuleFactLines } from "./ModuleFactLines";
import { ModuleReference } from "./ModuleReference";

/**
 * A module's Modulinfo (`/studium/info/<code>`, from the module page's last row; module page declutter, round 2): what a
 * student looks up once or twice a semester, off the page they open every week (`ModuleReference`). Titled by what it is, the
 * module under the title as on a folder's page, which leads back to the module.
 */
export function ModuleInfoScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { study, timetable } = useSnapshotSelector((s) => ({ study: s.study, timetable: s.timetable }), shallowEqual);
  const { today } = useNow();
  const moduleCode: ModuleCode = code ?? "";
  const module = catalogModule(study.catalog, moduleCode);
  if (!module) {
    return (
      <Screen head={{ title: "Modulinfo", back: true }}>
        <EmptyState text="Dieses Modul steht nicht im Katalog." />
      </Screen>
    );
  }
  const running = semesterModules(study, today, timetable).includes(moduleCode);
  return (
    <Screen
      head={{
        title: "Modulinfo",
        back: true,
        below: <ModuleLine code={moduleCode} text={moduleLabel(study.catalog, moduleCode)} />,
      }}
    >
      <ModuleReference
        code={moduleCode}
        facts={
          <ModuleFactLines
            catalog={study.catalog}
            module={module}
            state={stateOf(study.modules, moduleCode)}
            track={study.profile.track}
            running={running}
          />
        }
      />
    </Screen>
  );
}
