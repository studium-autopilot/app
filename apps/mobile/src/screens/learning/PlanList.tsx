import { catalogModule, planExam, semesterModules, semesterOfDate, type ListSuggestion } from "@studium-autopilot/core";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { desktopScreens } from "../../native/desktopPlatform";
import { shallowEqual, useActions, useSnapshotSelector } from "../../state/store";
import { openPageLink } from "../../runtime/navigation";
import { moduleShort } from "../model/modules";
import { useNow } from "../model/useNow";
import { DenseRow, EmptyState, RowGroup } from "../../ui";
import { useMissingData } from "../today/useDataState";
import { hasExam } from "../study/studyModel";
import { sheetStart, startHint } from "./chapterListModel";
import { chooseFrom } from "./deckMenus";
import { useCodeBlock } from "./useCodeBlock";

/**
 * Lernplan after the modules with a plan (`PlanOverview`): **Ohne Lernplan**, a row per module of this semester that has no
 * chapter list, which opens the sheet to make one (No. 16; its meta says what the sheet starts with). While no module has a
 * plan, a sentence and a button lead there first (Philip, 23.12.), asking which module where there are several; without a module
 * that needs one, to Studium, where the semester's modules are set. Before the central data is there neither is known, and
 * Heute's card above says so (`LearningToday`).
 */
export function PlanList() {
  const {
    plan: plans,
    study,
    timetable,
    documents,
  } = useSnapshotSelector(
    (s) => ({ plan: s.plan, study: s.study, timetable: s.timetable, documents: s.documents }),
    shallowEqual,
  );
  const actions = useActions();
  const codeBlock = useCodeBlock();
  const { today } = useNow();
  const missing = useMissingData();
  const semester = semesterOfDate(today);
  // Modules that need a plan: this semester's, with an exam still ahead, counted toward the degree, and no chapter list.
  const without = semesterModules(study, today, timetable).filter((code) => {
    const module = catalogModule(study.catalog, code);
    if (!module || !module.ects || !hasExam(study.catalog, module) || plans.modules.some((m) => m.moduleCode === code))
      return false;
    return planExam(study, semester, code, today) !== null;
  });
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
  const start = () =>
    without.length === 1
      ? enter(without[0]!)
      : chooseFrom(
          "Für welches Modul?",
          without.map((code) => ({
            label: `${code} ${moduleShort(study.catalog, code)}`,
            onPress: () => enter(code),
          })),
        );
  const rows = without.length ? (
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
  ) : null;
  if (plans.modules.length || missing.central) return rows;
  return (
    <>
      <EmptyState
        text="Für deine Module dieses Semesters gibt es noch keine Kapitellisten."
        action={{ label: "Lernplan anlegen", onPress: start }}
      />
      {rows}
    </>
  );
}
