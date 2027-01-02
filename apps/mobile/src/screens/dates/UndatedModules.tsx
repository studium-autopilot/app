import {
  catalogModule,
  semesterOfDate,
  stateOf,
  type ExamPeriod,
  type IsoDate,
  type ModuleCode,
  type Registration,
  type StudyData,
} from "@studium-autopilot/core";
import { router } from "expo-router";
import { assessment, DenseRow, EmptyState, joinParts, RowGroup, type RowState } from "../../ui";
import { openPageLink } from "../../runtime/navigation";
import { moduleLabel, moduleShort, useModuleColour } from "../model/modules";
import { registeredBy, type AlmaExamState } from "./almaEnrollments";
import { isRegisteredFor } from "./almaRegistration";

/** "angemeldet", or Alma's word for another status. */
function registrationStates(alma: AlmaExamState | null, registered: boolean): RowState[] {
  if (registered) return [{ label: "angemeldet", tone: "good" }];
  return alma?.kind === "status" ? [{ label: alma.text, tone: "warn" }] : [];
}

/**
 * "Termin folgt": the modules whose exam has no date yet, each a row that opens its module, in the list's own row (review o2: 17 pt
 * chips stood larger than every exam's title; review s1: small tags read as a footnote). The meta says what kind of exam is coming.
 * One registered for a sitting whose period this semester is over was written: "Ergebnis offen", and the row opens its status for
 * the grade (audit 05.12.). Registered: Alma's page "Belegungen" lists it (`almaOf`), or the student said so; a status Alma gives
 * in another word stands in that word.
 */
export function ToFollowGroup({
  codes,
  study,
  today,
  almaOf,
}: {
  codes: readonly ModuleCode[];
  study: StudyData;
  today: IsoDate;
  almaOf: (code: ModuleCode) => AlmaExamState | null;
}) {
  const colourOf = useModuleColour();
  if (!codes.length) return null;
  return (
    <RowGroup label="Termin folgt">
      {codes.map((code) => {
        const module = catalogModule(study.catalog, code);
        const state = stateOf(study.modules, code);
        const alma = almaOf(code);
        const registered = registeredBy(alma, state?.status === "registered");
        const sitting = state?.examSitting ?? "main";
        const over =
          registered &&
          study.calendar.examPeriods.some(
            (p) => p.sitting === sitting && p.semester === semesterOfDate(today) && p.end < today,
          );
        const form = module?.assessment ? assessment(module.assessment) : undefined;
        const states: RowState[] = over
          ? [{ label: "Ergebnis offen", tone: "neutral" }]
          : registrationStates(alma, registered);
        const meta = over ? joinParts("Note eintragen", form) : form;
        return (
          <DenseRow
            key={code}
            title={moduleShort(study.catalog, code)}
            block={{ code, color: colourOf(code) }}
            states={states}
            meta={meta}
            end={{ kind: "chevron" }}
            onPress={() =>
              router.push(
                over
                  ? { pathname: "/modulstatus", params: { code } }
                  : { pathname: "/studium/[code]", params: { code } },
              )
            }
            accessibilityLabel={joinParts(
              moduleLabel(study.catalog, code),
              "Termin folgt",
              ...states.map((s) => s.label),
              meta,
            )}
          />
        );
      })}
    </RowGroup>
  );
}

/**
 * "Ohne Prüfungstermin": this semester's modules examined in another way (Hausarbeit, portfolio) or not at all, each with the
 * form its handbook names, so a student sees that no date is missing. Such a module is registered in Alma too, and says so as one
 * whose date follows.
 */
export function WithoutDateGroup({
  codes,
  study,
  almaOf,
}: {
  codes: readonly ModuleCode[];
  study: StudyData;
  almaOf: (code: ModuleCode) => AlmaExamState | null;
}) {
  const colourOf = useModuleColour();
  if (!codes.length) return null;
  return (
    <RowGroup label="Ohne Prüfungstermin">
      {codes.map((code) => {
        const form = assessment(catalogModule(study.catalog, code)?.assessment ?? "");
        const alma = almaOf(code);
        const states = registrationStates(
          alma,
          registeredBy(alma, stateOf(study.modules, code)?.status === "registered"),
        );
        return (
          <DenseRow
            key={code}
            title={moduleShort(study.catalog, code)}
            block={{ code, color: colourOf(code) }}
            states={states}
            meta={form}
            end={{ kind: "chevron" }}
            onPress={() => router.push({ pathname: "/studium/[code]", params: { code } })}
            accessibilityLabel={joinParts(
              moduleLabel(study.catalog, code),
              "ohne Prüfungstermin",
              ...states.map((s) => s.label),
              form,
            )}
          />
        );
      })}
    </RowGroup>
  );
}

/** No exam and no module of this semester to list; while none is planned (`unplanned`), the way to choose some. */
export function NoExams({ unplanned }: { unplanned: boolean }) {
  if (!unplanned) return <EmptyState text="Keine Prüfungen geplant." />;
  return (
    <EmptyState
      text="Keine Prüfungen geplant. Wähle zuerst deine Module unter Studium."
      action={{ label: "Module wählen", onPress: () => openPageLink("/studium") }}
    />
  );
}

/**
 * A Nachholtermin's modules without a date in it yet (`OverviewPeriod.due`): failed in the Haupttermin, or the student chose it.
 * Each needs its own registration (BRPO/MRPO § 26 Abs. 1), which the row says until the window has closed (then the card says
 * the one way left); "noch anmelden" while it is open. Registered: Alma's page lists it (`almaOf`), or the student said so. The
 * app never says a first attempt may be taken there (unconfirmed, P010).
 */
export function DueRows({
  codes,
  period,
  phase,
  study,
  almaOf,
}: {
  codes: readonly ModuleCode[];
  period: ExamPeriod;
  phase: Registration["phase"] | undefined;
  study: StudyData;
  almaOf: (code: ModuleCode) => AlmaExamState | null;
}) {
  const colourOf = useModuleColour();
  return codes.map((code) => {
    const state = stateOf(study.modules, code);
    const alma = almaOf(code);
    const on = registeredBy(alma, isRegisteredFor(state, period.sitting));
    const said = registrationStates(alma, on);
    const states: RowState[] = said.length
      ? said
      : [
          ...(state?.status === "failed" ? [{ label: "nicht bestanden", tone: "bad" as const }] : []),
          ...(phase === "open" ? [{ label: "noch anmelden", tone: "warn" as const }] : []),
        ];
    const meta = joinParts("Termin folgt", on || phase === "closed" ? null : "eigene Anmeldung nötig");
    return (
      <DenseRow
        key={code}
        title={moduleShort(study.catalog, code)}
        block={{ code, color: colourOf(code) }}
        states={states}
        meta={meta}
        end={{ kind: "chevron" }}
        onPress={() => router.push({ pathname: "/studium/[code]", params: { code } })}
        accessibilityLabel={joinParts(moduleLabel(study.catalog, code), ...states.map((s) => s.label), meta)}
      />
    );
  });
}
