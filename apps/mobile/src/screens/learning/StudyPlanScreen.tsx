import { useState } from "react";
import { Screen } from "../../ui";
import { useSnapshotSelector } from "../../state/store";
import { PlanOverview } from "./PlanOverview";
import { PlanSetup } from "./PlanSetup";
import { PlanSettingsSheet } from "./PlanSettingsSheet";
import { asksForStand } from "./planSetupModel";
import { useMissingData } from "../today/useDataState";

/**
 * Lernplan: where the student stands, then what to learn today and this week beside the modules (`PlanOverview`); the hours per
 * week are one row away. The page scrolls as one. The slider symbol opens the settings. Until the student said where they stand
 * this semester, and when they want to say it again, the page is that question (`PlanSetup`).
 */
export function StudyPlanScreen() {
  const [settings, setSettings] = useState(false);
  const [again, setAgain] = useState(false);
  /** The study time changed on the question's page, kept with its answer; null: as stored. */
  const [minutes, setMinutes] = useState<readonly number[] | null>(null);
  const plan = useSnapshotSelector((s) => s.plan);
  const first = asksForStand(plan, useMissingData().central);
  const asks = first || (again && plan.modules.length > 0);
  return (
    <>
      <Screen
        // The question and the plan are two pages in one place: each starts at its top.
        key={asks ? "setup" : "plan"}
        head={{
          title: "Lernplan",
          actions: [
            { icon: "slider.horizontal.3", label: "Einstellungen des Lernplans", onPress: () => setSettings(true) },
          ],
        }}
      >
        {asks ? (
          <PlanSetup
            again={!first}
            minutes={minutes}
            onMinutes={setMinutes}
            onClose={() => {
              setAgain(false);
              setMinutes(null);
            }}
            onDays={() => setSettings(true)}
          />
        ) : (
          <PlanOverview onUpdate={() => setAgain(true)} />
        )}
      </Screen>
      <PlanSettingsSheet
        visible={settings}
        onClose={() => setSettings(false)}
        onUpdate={asks ? undefined : () => setAgain(true)}
        setup={asks ? { first, minutes: minutes ?? plan.settings.minutes, onMinutes: setMinutes } : undefined}
      />
    </>
  );
}
