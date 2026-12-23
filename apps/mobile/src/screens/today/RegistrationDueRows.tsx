import type { IsoDate } from "@studium-autopilot/core";
import { useMemo } from "react";
import { openPageLink } from "../../runtime/navigation";
import { shallowEqual, useSnapshotSelector } from "../../state/store";
import { DenseRow, openRegistrationAction, RowGroup, useTheme } from "../../ui";
import { registrationsDue } from "./registrationDue";

/**
 * Atop Heute while exams of the student's aren't registered and their window closes soon (`registrationsDue`), in Prüfungen's own
 * words: "4 Prüfungen nicht angemeldet", "noch 4 Tage", a row per closing day, opening the checklist. "Nächste Frist" can't say
 * it: a sheet due before the window closes takes the tile (UI review 22.12.).
 */
export function RegistrationDueRows({ today }: { today: IsoDate }) {
  const { study, enrollments } = useSnapshotSelector(
    (s) => ({ study: s.study, enrollments: s.enrollments }),
    shallowEqual,
  );
  const { colors } = useTheme();
  const due = useMemo(() => registrationsDue(study, today, enrollments), [study, today, enrollments]);
  if (!due.length) return null;
  return (
    <RowGroup>
      {due.map(({ window, unregistered }) => {
        const { what, left, warn } = openRegistrationAction(window, unregistered, today);
        return (
          <DenseRow
            key={window.event.id}
            title={what}
            states={left ? [{ label: left, tone: warn ? "warn" : "neutral" }] : undefined}
            block={{ symbol: "pencil.and.list.clipboard", color: warn ? colors.warn : colors.muted }}
            end={{ kind: "chevron" }}
            onPress={() => openPageLink("/pruefungen")}
          />
        );
      })}
    </RowGroup>
  );
}
