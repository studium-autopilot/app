import type { AgendaRow, IsoDate } from "@studium-autopilot/core";
import { router } from "expo-router";
import { useSnapshotSelector } from "../../state/store";
import { DenseRow, useKindColour, useLayout } from "../../ui";
import { agendaEvent, agendaKind, agendaMeta, agendaTitle, eventHref, eventPills } from "../model/events";
import { weekModuleName } from "../model/modules";
import { FlagDate } from "./FlagDate";

/**
 * A deadline, exam, event or registration window as a `DenseRow`: the day on a flag of its kind (`FlagDate`), the list's `next` one flying, the title, the
 * pills as coloured words and "in 4 Tagen · 12:00 · B110 Mathe". The module as the week's boxes name it ("Mathe" on an iPhone,
 * `weekModuleName`).
 */
export function CompactAgendaRow({ row, today, next }: { row: AgendaRow; today: IsoDate; next?: boolean }) {
  const kindColour = useKindColour();
  const study = useSnapshotSelector((s) => s.study);
  const { regular } = useLayout();
  const event = agendaEvent(row);
  const kind = agendaKind(row);
  return (
    <DenseRow
      title={agendaTitle(row)}
      // Never "…" (Philip's photo, 12.11.: "… beim Rechenzentru…"): a long title wraps whole, as the other rows do.
      leading={<FlagDate date={row.date} kind={kind} color={kindColour(kind)} next={next} />}
      states={eventPills(event)}
      meta={agendaMeta(row, today, (code) => weekModuleName(study.catalog, code, regular))}
      onPress={() => router.push(eventHref(event.id))}
    />
  );
}
