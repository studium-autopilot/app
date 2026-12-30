import { semesterOfDate, type ListSuggestion } from "@studium-autopilot/core";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { desktopScreens } from "../../native/desktopPlatform";
import { shallowEqual, useActions, useSnapshotSelector } from "../../state/store";
import { openPageLink } from "../../runtime/navigation";
import { moduleShort } from "../model/modules";
import { useNow } from "../model/useNow";
import { DenseRow, EmptyState, RowGroup } from "../../ui";
import { useMissingData } from "../today/useDataState";
import { sheetStart, startHint } from "./chapterListModel";
import { useCodeBlock } from "./useCodeBlock";

/**
 * Lernplan after the modules with a plan (`PlanOverview`): **Ohne Lernplan**, a row per module of this semester that has no
 * chapter list (`PlanSnapshot.without`), which opens the sheet to make one (No. 16; its meta says what the sheet starts with).
 * Without a module that needs a plan, a sentence and the way to Studium, where the semester's modules are set. Before the central
 * data is there neither is known, and Heute's card above says so (`LearningToday`).
 */
export function PlanList() {
  const {
    plan: plans,
    study,
    documents,
  } = useSnapshotSelector((s) => ({ plan: s.plan, study: s.study, documents: s.documents }), shallowEqual);
  const actions = useActions();
  const codeBlock = useCodeBlock();
  const { today } = useNow();
  const missing = useMissingData();
  const semester = semesterOfDate(today);
  const without = plans.without.map((m) => m.moduleCode);
  // The best suggestion per module, read from the device when the modules or their documents change.
  const [found, setFound] = useState<ReadonlyMap<string, ListSuggestion>>(new Map());
  const codes = without.join(" ");
  useEffect(() => {
    let open = true;
    void Promise.all(
      codes
        .split(" ")
        .filter(Boolean)
        .map(async (code) => [code, (await actions.learning.chapterSuggestions(code))[0]] as const),
    ).then(
      (pairs) =>
        open &&
        setFound(new Map(pairs.filter((pair): pair is readonly [string, ListSuggestion] => pair[1] !== undefined))),
    );
    return () => {
      open = false;
    };
  }, [actions, codes, documents]);
  const enter = (code: string) => router.push({ pathname: "/kapitel", params: { code } });
  if (!plans.modules.length && !without.length && !missing.central)
    return (
      <EmptyState
        text="In diesem Semester steht für kein Modul eine Prüfung an."
        action={{ label: "Module ansehen", onPress: () => openPageLink("/studium") }}
      />
    );
  if (!without.length) return null;
  return (
    <RowGroup label="Ohne Lernplan">
      {without.map((code) => (
        <DenseRow
          key={code}
          title={moduleShort(study.catalog, code)}
          block={codeBlock(code)}
          meta={startHint(sheetStart(code, semester, plans.lists), found.get(code), desktopScreens())}
          end={{ kind: "chevron" }}
          onPress={() => enter(code)}
        />
      ))}
    </RowGroup>
  );
}
