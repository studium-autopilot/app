import { examOf, type IsoDate, type ProgressSemester, type StudyData } from "@studium-autopilot/core";
import { decimal, DenseRow, ects, joinParts, RowGroup } from "../../ui";
import { ModuleRow } from "./ModuleRow";
import { hasExam, type ModuleItem, type SemesterGroup } from "./studyModel";

function semesterLabel(semester: ProgressSemester): string {
  const { entry } = semester;
  const name = joinParts(
    entry.studySemester ? `${entry.studySemester}. FS` : entry.leave && "Urlaubssemester",
    entry.semester.name,
  );
  if (!semester.plannedEcts) return name;
  return joinParts(
    name,
    semester.when === "future"
      ? ects(semester.plannedEcts)
      : `${decimal(semester.earnedEcts)} / ${ects(semester.plannedEcts)}`,
  );
}

/**
 * A semester's modules under its name and ECTS, then those the student may choose there. The running semester's say their coming
 * exam, as Obsidian's Lupe did.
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
  const items = group?.items ?? [];
  const choosable = group?.choosable ?? [];
  return (
    <RowGroup label={semesterLabel(semester)}>
      {items.map((item) => (
        <ModuleRow key={item.module.code} item={item} exam={examOfRow(item)} onPress={() => onOpen(item.module.code)} />
      ))}
      {choosable.map((item) => (
        <ModuleRow key={item.module.code} item={item} choosable onPress={() => onOpen(item.module.code)} />
      ))}
      {items.length + choosable.length === 0 ? <DenseRow title="Nichts geplant" dimmed /> : null}
    </RowGroup>
  );
}
