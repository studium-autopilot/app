import type { AgendaRow, IsoDate } from "@studium-autopilot/core";
import type { SFSymbol } from "expo-symbols";
import { router } from "expo-router";
import { DateBlock } from "../../ui/DateBlock";
import { useKindColour } from "../../ui/EventChip";
import type { DateKind } from "../../ui/labels";
import { Row } from "../../ui/Row";
import { agendaEvent, agendaKind, agendaMeta, agendaTitle, eventHref, eventPills } from "../model/events";

/** An exam period's clipboard holds several exams where an exam is one pencil; a lecture-free entry is a pause, as the university names its breaks. */
export const KIND_SYMBOL: Readonly<Record<DateKind, SFSymbol>> = {
  deadline: "hourglass",
  exam: "pencil.line",
  uni: "building.columns",
  event: "person.2",
  examPeriod: "pencil.and.list.clipboard",
  lectureFree: "pause",
};

/** A deadline, exam or event in a list: its day as a block in the kind's colour, title, pills, distance · time · module. */
export function AgendaRowView({ row, today }: { row: AgendaRow; today: IsoDate }) {
  const kindColour = useKindColour();
  const event = agendaEvent(row);
  const kind = agendaKind(row);
  return (
    <Row
      title={agendaTitle(row)}
      leading={<DateBlock date={row.date} color={kindColour(kind)} />}
      pills={eventPills(event)}
      meta={agendaMeta(row, today)}
      end={{ kind: "chevron" }}
      onPress={() => router.push(eventHref(event.id))}
    />
  );
}
