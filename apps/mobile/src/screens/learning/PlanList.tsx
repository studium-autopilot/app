import { catalogModule, examOf, semesterModules, semesterOfDate, type ListSuggestion } from "@studium-autopilot/core";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { desktopScreens } from "../../native/desktopPlatform";
import { shallowEqual, useActions, useSnapshotSelector } from "../../state/store";
import { moduleShort } from "../model/modules";
import { useNow } from "../model/useNow";
import { DenseRow, EmptyState, RowGroup } from "../../ui";
import { hasExam } from "../study/studyModel";
import { sheetStart, startHint } from "./chapterListModel";
import { useCodeBlock } from "./useCodeBlock";

/**
 * Lernplan after the modules with a plan (`PlanOverview`): **Ohne Lernplan**, a row per module of this semester that has no
 * chapter list, which opens the sheet to make one (No. 16; its meta says what the sheet starts with). When no module has a list
 * and none needs one, the one sentence that says so.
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
  const semester = semesterOfDate(today);
  // Modules that need a plan: this semester's, with an exam still ahead, counted toward the degree, and no chapter list.
  const without = semesterModules(study, today, timetable).filter((code) => {
    const module = catalogModule(study.catalog, code);
    if (!module || !module.ects || !hasExam(study.catalog, module) || plans.modules.some((m) => m.moduleCode === code))
      return false;
    const exam = examOf(study, today, code);
    return !exam || exam.date >= today;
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
  if (!plans.modules.length && !without.length)
    return <EmptyState text="Für deine Module dieses Semesters gibt es noch keine Kapitellisten." />;
  return without.length ? (
    <RowGroup label="Ohne Lernplan">
      {without.map((code) => (
        <DenseRow
          key={code}
          title={moduleShort(study.catalog, code)}
          block={codeBlock(code)}
          meta={startHint(sheetStart(code, semester, plans.lists), found.get(code), desktopScreens())}
          end={{ kind: "chevron" }}
          onPress={() => router.push({ pathname: "/kapitel", params: { code } })}
        />
      ))}
    </RowGroup>
  ) : null;
}
