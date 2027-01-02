import {
  examOf,
  unitOf,
  type AmountUnit,
  type IsoDate,
  type ProgressSemester,
  type StudyData,
} from "@studium-autopilot/core";
import { useState } from "react";
import { amount, DenseRow, joinParts, RowGroup } from "../../ui";
import { ModuleRow } from "./ModuleRow";
import { doneOfPlanned } from "./semesterPlan";
import { hasExam, type ModuleItem, type SemesterGroup } from "./studyModel";

function semesterLabel(semester: ProgressSemester, unit: AmountUnit): string {
  const { entry } = semester;
  const name = joinParts(
    entry.studySemester ? `${entry.studySemester}. FS` : entry.leave && "Urlaubssemester",
    entry.semester.name,
  );
  if (!semester.plannedEcts) return name;
  return joinParts(
    name,
    semester.when === "future" ? amount(semester.plannedEcts, unit) : doneOfPlanned(semester, unit),
  );
}

/** So many modules to choose stand open; a Master's first semester has 50 to 200 of them, which buried what follows. */
const CHOOSABLE = 8;

/**
 * A semester's modules under its name and ECTS, then those the student may choose there, behind one row where they are many: the
 * student's own never fold. The running semester's say their coming exam, as Obsidian's Lupe did.
 */
export function SemesterModules({
  study,
  semester,
  group,
  today,
  onOpen,
}: {
  study: StudyData;
  semester: ProgressSemester;
  group: SemesterGroup | undefined;
  today: IsoDate;
  onOpen: (code: string) => void;
}) {
  const examOfRow = (item: ModuleItem) => {
    const exam =
      semester.when === "current" && hasExam(study.catalog, item.module)
        ? examOf(study, today, item.module.code)
        : null;
    return exam?.open ? { exam, today } : null;
  };
  const [open, setOpen] = useState(false);
  const items = group?.items ?? [];
  const choosable = group?.choosable ?? [];
  const folds = choosable.length > CHOOSABLE;
  return (
    <RowGroup label={semesterLabel(semester, unitOf(study.catalog))}>
      {items.map((item) => (
        <ModuleRow key={item.module.code} item={item} exam={examOfRow(item)} onPress={() => onOpen(item.module.code)} />
      ))}
      {folds ? (
        <DenseRow
          title={`${choosable.length} wählbare Module`}
          end={{ kind: "disclosure", open }}
          onPress={() => setOpen(!open)}
        />
      ) : null}
      {(folds && !open ? [] : choosable).map((item) => (
        <ModuleRow key={item.module.code} item={item} choosable onPress={() => onOpen(item.module.code)} />
      ))}
      {items.length + choosable.length === 0 ? <DenseRow title="Nichts geplant" dimmed /> : null}
    </RowGroup>
  );
}
