import type { AgendaRow, IsoDate } from "@studium-autopilot/core";
import { router } from "expo-router";
import { useSnapshot } from "../../state/store";
import { DenseRow } from "../../ui/DenseRow";
import { useKindColour } from "../../ui/EventChip";
import { useLayout } from "../../ui/useLayout";
import { agendaEvent, agendaKind, agendaMeta, agendaTitle, eventHref, eventPills } from "../model/events";
import { weekModuleName } from "../model/modules";

/**
 * A deadline, exam, event or registration window as a `DenseRow`: the day as a slim block in the kind's colour, the title, the
 * pills as coloured words and "in 4 Tagen · 12:00 · B110 Mathe". Heute's lists; any list of dates can take it instead of
 * `AgendaRowView`. The module as the week's boxes name it ("Mathe" on an iPhone, `weekModuleName`).
 */
export function CompactAgendaRow({ row, today }: { row: AgendaRow; today: IsoDate }) {
  const kindColour = useKindColour();
  const { study } = useSnapshot();
  const { regular } = useLayout();
  const event = agendaEvent(row);
  return (
    <DenseRow
      title={agendaTitle(row)}
      // Never "…" (Philip's photo, 12.11.: "… beim Rechenzentru…"): a long title wraps whole, as the other rows do.
      date={{ date: row.date, color: kindColour(agendaKind(row)) }}
      states={eventPills(event)}
      meta={agendaMeta(row, today, (code) => weekModuleName(study.catalog, code, regular))}
      onPress={() => router.push(eventHref(event.id))}
    />
  );
}
