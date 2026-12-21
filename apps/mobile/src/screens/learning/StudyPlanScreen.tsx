import { useState } from "react";
import { Screen } from "../../ui";
import { PlanOverview } from "./PlanOverview";
import { PlanSettingsSheet } from "./PlanSettingsSheet";

/**
 * Lernplan: where the student stands, then what to learn today and this week beside the modules (`PlanOverview`); the hours per
 * week are one row away. The page scrolls as one. The slider symbol opens the settings.
 */
export function StudyPlanScreen() {
  const [settings, setSettings] = useState(false);
  return (
    <>
      <Screen
        head={{
          title: "Lernplan",
          actions: [
            { icon: "slider.horizontal.3", label: "Einstellungen des Lernplans", onPress: () => setSettings(true) },
          ],
        }}
      >
        <PlanOverview />
      </Screen>
      <PlanSettingsSheet visible={settings} onClose={() => setSettings(false)} />
    </>
  );
}
