import { type IsoDate, type ProgrammeCatalog } from "@studium-autopilot/core";
import { router } from "expo-router";
import {
  count,
  DenseRow,
  distance,
  endsSoon,
  guessState,
  joinParts,
  RowGroup,
  shortDate,
  useKindColour,
} from "../../ui";
import { eventHref } from "../model/events";
import { moduleLabel } from "../model/modules";
import type { DecisionDeadline } from "./decisionDeadlines";
import { withdrawalCondition } from "./withdrawal";

/**
 * "Fristen": each decision as a row led by its day in the deadline colour, what to decide and how far away it is; a deadline in
 * its last week names it in amber, as everywhere. A row opens what it is about: the window's entry or the exam.
 */
export function DeadlineList({
  deadlines,
  catalog,
  today,
}: {
  deadlines: readonly DecisionDeadline[];
  catalog: ProgrammeCatalog;
  today: IsoDate;
}) {
  const kindColour = useKindColour();
  if (!deadlines.length) return null;
  return (
    <RowGroup label="Fristen">
      {deadlines.map((deadline) => {
        const { title, detail, eventId } = describe(deadline, catalog, today);
        const soon = endsSoon(deadline.date, today);
        const guess = deadline.kind === "registration" ? guessState(deadline.window.event) : null;
        return (
          <DenseRow
            key={`${deadline.kind}-${eventId}-${deadline.date}`}
            title={title}
            date={{ date: deadline.date, color: kindColour("deadline") }}
            states={[
              ...(soon ? [{ label: distance(deadline.date, today), tone: "warn" as const }] : []),
              ...(guess ? [guess] : []),
            ]}
            meta={joinParts(soon ? null : distance(deadline.date, today), detail)}
            onPress={() => router.push(eventHref(eventId))}
          />
        );
      })}
    </RowGroup>
  );
}

function describe(
  deadline: DecisionDeadline,
  catalog: ProgrammeCatalog,
  today: IsoDate,
): { title: string; detail: string | null; eventId: string } {
  const name = (code: string | undefined, fallback: string) => (code ? moduleLabel(catalog, code) : fallback);
  switch (deadline.kind) {
    case "registration": {
      const { window, exam, sitting } = deadline;
      const opens = window.phase === "upcoming" && window.from ? `ab ${shortDate(window.from, today)}` : null;
      if (exam)
        return {
          title: `Anmeldung ${name(exam.moduleCode, exam.event.title)}`,
          detail: joinParts("eigene Frist", opens),
          eventId: window.event.id,
        };
      const what = sitting === "resit" ? "Nachholtermin" : "Haupttermin";
      return {
        title: `Anmeldung ${what} endet`,
        detail: joinParts(opens, sitting === "resit" ? "eigene Anmeldung für jede Wiederholung" : null),
        eventId: window.event.id,
      };
    }
    case "withdrawal":
      return {
        title: `Abmelden ${name(deadline.exam.moduleCode, deadline.exam.event.title)}`,
        detail: joinParts(
          withdrawalCondition(deadline.by, today),
          `ohne Grund, Prüfung ${shortDate(deadline.exam.date, today)}`,
        ),
        eventId: deadline.exam.event.id,
      };
    case "disadvantage":
      return {
        title: "Nachteilsausgleich beantragen",
        detail: `falls nötig, ${count(deadline.weeks, "Woche", "Wochen")} vor ${name(deadline.exam.moduleCode, deadline.exam.event.title)}`,
        eventId: deadline.exam.event.id,
      };
  }
}
