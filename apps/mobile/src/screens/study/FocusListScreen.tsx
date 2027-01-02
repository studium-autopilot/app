import { focusArea } from "@studium-autopilot/core";
import { router } from "expo-router";
import { useActions, useSnapshotSelector } from "../../state/store";
import { Button, DenseRow, EmptyState, joinParts, RowGroup, Screen, Txt } from "../../ui";
import { areaName } from "./examText";

const WRITTEN = { exam: "Klausur", paper: "Studienarbeit", either: "Klausur oder Studienarbeit" } as const;

/**
 * Law's Schwerpunktbereiche, to look around in before choosing: each opens its page, where a student takes it (`FocusScreen`).
 * The choice can go back to open at any time.
 */
export function FocusListScreen() {
  const study = useSnapshotSelector((s) => s.study);
  const actions = useActions();
  const { focus } = study.catalog;
  const chosen = focusArea(study.catalog, study.modules);
  if (!focus) {
    return (
      <Screen head={{ title: "Schwerpunktbereiche", back: true }}>
        <EmptyState text="Dein Studiengang hat keine Schwerpunktbereiche dieser Art." />
      </Screen>
    );
  }
  return (
    <Screen head={{ title: "Schwerpunktbereiche", back: true }}>
      <Txt tone="muted">
        {chosen
          ? "Du kannst jederzeit wechseln, bis du die Zulassung zum schriftlichen Teil beantragst."
          : `Du wählst einen von ${focus.areas.length}. Die Fakultät plant ihn ab dem ${focus.fromStudySemester}. Semester ein, nach der Zwischenprüfung.`}
      </Txt>
      <RowGroup>
        {focus.areas.map((area) => (
          <DenseRow
            key={area.id}
            title={areaName(area)}
            {...(area === chosen ? { states: [{ label: "deine Wahl", tone: "good" as const }] } : {})}
            meta={joinParts(WRITTEN[area.written], "mündliche Prüfung")}
            end={{ kind: "chevron" }}
            onPress={() => router.push({ pathname: "/studium/schwerpunkt/[bereich]", params: { bereich: area.id } })}
          />
        ))}
      </RowGroup>
      {chosen ? (
        <Button
          label="Wahl wieder offen lassen"
          variant="quiet"
          onPress={() => void actions.study.setModuleState(focus.module, { countsIn: undefined })}
        />
      ) : null}
    </Screen>
  );
}
