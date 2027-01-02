import {
  isDone,
  type AmountUnit,
  type Exam,
  type GradeScale,
  type IsoDate,
  type OrientationKind,
} from "@studium-autopilot/core";
import type { RowState } from "../../ui";
import {
  guessState,
  joinParts,
  keepParts,
  markLabel,
  moduleAmount,
  ORIENTATION_LABEL,
  shortDate,
  typeset,
} from "../../ui/text";
import { rowPills, type ModuleItem } from "./studyModel";

/** What a module row of Studium draws (`ModuleRow`), in `DenseRow`'s slots. */
export interface ModuleRowParts {
  title: string;
  states: RowState[];
  meta: string | undefined;
  /** Undefined where the ECTS lead the meta line instead (`largeText`). */
  value: string | undefined;
  accessibilityLabel: string;
}

/** The German grades, where a caller names no scale. */
const GRADES: GradeScale = { steps: [], passedUpTo: 4, decimals: 1 };

/**
 * A module row of Studium, a page for planning the study (Philip, 05.12.: "Dieser Bildschirm ist nur für Studium planen … Module
 * sollten hier nicht anzeigen das es neue Texte gibt. Stattdessen die relevanten Infos für Studienplanung wie ects klar
 * formatieren"): code and short name as the title, the ECTS on the right, where a column of rows reads like the semester's sum;
 * then the status where it isn't open, a passed module's grade beside it, the exam where `exam` is given (the running semester)
 * as a plain date, "OP" where the module counts for the Orientierungsprüfung (`orientation`), and the full name last, the one
 * part a narrow row can spare. No document news: what is new in ILIAS stays on Heute, Unterlagen and the module's page.
 * At the accessibility sizes (`largeText`) the ECTS lead the meta line instead: beside the text at twice the size, the column
 * left "B220 Marketing" too little room, and it broke inside its words (text-fit sweep, 320–390 pt). The name's long words take
 * `typeset`'s soft hyphens, as the meta line, set in parts, doesn't get them from `Txt`: "Wirtschaftswissenschaft" broke inside
 * at 320 pt beside the ECTS.
 */
export function moduleRowParts(
  item: ModuleItem,
  {
    choosable = false,
    exam = null,
    orientation = null,
    largeText = false,
    scale = GRADES,
    unit = "ects",
  }: {
    choosable?: boolean;
    exam?: { exam: Exam; today: IsoDate } | null;
    orientation?: OrientationKind | null;
    largeText?: boolean;
    /** The module's grade scale (`moduleScale`): its grade reads "Note 2,3" or "11 Punkte". */
    scale?: GradeScale;
    /** What the catalog counts (`unitOf`); a lecture that counts for no Leistung names no amount. */
    unit?: AmountUnit;
  },
): ModuleRowParts {
  const { code, short, title } = item.module;
  const status = item.state?.status ?? "open";
  const graded: RowState[] =
    !choosable && item.state?.grade !== undefined && isDone(status)
      ? [{ label: markLabel(item.state.grade, scale), tone: "ink" }]
      : [];
  const coming = exam && exam.exam.date >= exam.today ? exam : null;
  const examStates: RowState[] = coming
    ? [
        {
          label: keepParts(
            `${coming.exam.sitting === "resit" ? "Nachholprüfung" : "Prüfung"} ${shortDate(coming.exam.date, coming.today)}`,
          ),
          tone: "ink",
        },
        ...[guessState(coming.exam)].filter((state) => state !== null),
      ]
    : [];
  const states = [...rowPills(item, choosable), ...graded, ...examStates];
  // The name once: a catalog whose short name is the name says it only in the title.
  const named = short && short !== title ? title : null;
  const { until } = item;
  const credits =
    until === undefined ? moduleAmount(item.module.ects, unit) : isDone(status) ? null : `bis ${until}. FS`;
  const meta = joinParts(
    largeText ? credits : null,
    orientation ? ORIENTATION_LABEL[orientation].short : null,
    named ? typeset(named) : null,
  );
  return {
    title: `${code} ${short ?? title}`,
    states,
    meta: meta ? keepParts(meta) : undefined,
    value: largeText || credits === null ? undefined : credits,
    accessibilityLabel: [
      `${code} ${title}`,
      ...states.map((state) => state.label),
      orientation ? ORIENTATION_LABEL[orientation].name : null,
      until !== undefined && credits !== null ? `läuft bis zum ${until}. Fachsemester` : credits,
    ]
      .filter((part) => part !== null)
      .join(", "),
  };
}
