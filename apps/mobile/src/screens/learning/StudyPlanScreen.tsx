import { useState } from "react";
import { Screen, useShowsPoster } from "../../ui";
import { useSnapshotSelector } from "../../state/store";
import { PlanOverview } from "./PlanOverview";
import { PlanSetup } from "./PlanSetup";
import { PlanSetupAsked } from "./PlanSetupAsked";
import { PlanSetupDone } from "./PlanSetupDone";
import { PlanSetupOffer } from "./PlanSetupOffer";
import { PlanSettingsSheet } from "./PlanSettingsSheet";
import { asksForStand } from "./planSetupModel";
import { useAnswers, useHandoff } from "./useHandoff";
import { useUnlock } from "./useUnlock";
import { useMissingData } from "../today/useDataState";

/**
 * Lernplan: where the student stands, then what to learn today and this week beside the modules (`PlanOverview`); the hours per
 * week are one row away. The page scrolls as one. The slider symbol opens the settings. Until the student said where they stand
 * this semester, the page is a lock their assistant opens (`PlanSetupOffer`, then `PlanSetupAsked` while one is at it); where none can
 * be connected, or when the student wants to say it themselves, check it or say it again, it is that question with its bars
 * (`PlanSetup`). The plan made for the first time shows the lock open for a moment (`PlanSetupDone`).
 */
export function StudyPlanScreen() {
  const [settings, setSettings] = useState(false);
  const [again, setAgain] = useState(false);
  /** The study time changed on the question's page, kept with its answer; null: as stored. */
  const [minutes, setMinutes] = useState<readonly number[] | null>(null);
  const plan = useSnapshotSelector((s) => s.plan);
  const available = useSnapshotSelector((s) => s.connector.available);
  const { linked, assistant } = useHandoff();
  const first = asksForStand(plan, useMissingData().central);
  const asks = first || (again && plan.modules.length > 0);
  // On the bars too: the assistant may still be writing while the student looks.
  useAnswers(asks && assistant !== null);
  // The bars instead of the lock, for this turn only: an assistant started from the bars brings its lock back.
  const turn = assistant?.choice ?? "none";
  const [self, setSelf] = useState<string | null>(null);
  const locked = first && self !== turn && (assistant !== null || available || linked.length > 0);
  const { unlock, opening, ready, seen } = useUnlock();
  useShowsPoster(locked || opening);
  const cover = opening ? <PlanSetupDone ready={ready} onEnd={seen} /> : null;
  if (locked)
    return (
      <>
        {assistant ? (
          <PlanSetupAsked assistant={assistant} onReview={() => setSelf(turn)} onUnlock={unlock} />
        ) : (
          <PlanSetupOffer onSelf={() => setSelf(turn)} />
        )}
        {cover}
      </>
    );
  return (
    <>
      <Screen
        // The question and the plan are pages in one place: each starts at its top.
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
            onUnlock={async (answer) => {
              const made = await unlock(answer);
              if (made) setMinutes(null);
              return made;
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
      {cover}
    </>
  );
}
