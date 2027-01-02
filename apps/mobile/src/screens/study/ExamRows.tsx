import { focusArea, type IsoDate, type ModuleCode, type StudyData } from "@studium-autopilot/core";
import { router } from "expo-router";
import { DenseRow, RowGroup } from "../../ui";
import { examRows, type ExamRow } from "./examText";

/**
 * Law's ways to the Schwerpunktbereich and the Freiversuch: both on Studium from the semester they matter, and each on the page of
 * the Leistung it belongs to, whatever the semester.
 */
export function ExamRows({
  study,
  today,
  studySemester,
  code,
}: {
  study: StudyData;
  today: IsoDate;
  studySemester: number | null;
  /** Only the row of this Leistung's page. */
  code?: ModuleCode;
}) {
  const { focus } = study.catalog;
  if (!focus) return null;
  const of: ExamRow["key"] | null =
    code === focus.module || code === focus.exam ? "focus" : code === "StP" ? "attempt" : null;
  const rows = examRows(study, today, code === undefined ? studySemester : focus.fromStudySemester).filter(
    (row) => code === undefined || row.key === of,
  );
  if (!rows.length) return null;
  const area = focusArea(study.catalog, study.modules);
  const open = (key: ExamRow["key"]) => {
    if (key === "attempt") router.push("/studium/freiversuch");
    else if (area) router.push({ pathname: "/studium/schwerpunkt/[bereich]", params: { bereich: area.id } });
    else router.push("/studium/schwerpunkt");
  };
  return (
    <RowGroup label={code === undefined ? "Examen" : undefined}>
      {rows.map((row) => (
        <DenseRow
          key={row.key}
          title={row.title}
          meta={row.meta}
          end={{ kind: "chevron" }}
          onPress={() => open(row.key)}
        />
      ))}
    </RowGroup>
  );
}
