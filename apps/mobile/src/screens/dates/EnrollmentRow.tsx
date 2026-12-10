import { router } from "expo-router";
import { Row } from "../../ui/Row";
import { RowGroup } from "../../ui/RowGroup";
import { eventHref } from "../model/events";
import type { EnrollmentLine } from "./enrollment";
import { joinParts } from "../../ui/format";
import { goBack } from "../../ui/navigation";

/**
 * A course's open or coming enrollment window on a date sheet, as a row of its own: "Anmeldung bis Fr 21.11., 12:00" over
 * "in 5 Tagen · Alma", the meta amber within the last week, "angemeldet" as in Anmeldungen. It opens the window, where the student
 * ticks it off, hides it or opens Alma.
 */
export function EnrollmentRow({ line }: { line: EnrollmentLine }) {
  return (
    <RowGroup>
      <Row
        title={line.text}
        pills={line.registered ? [{ label: "angemeldet", tone: "good" }] : undefined}
        meta={joinParts(line.distance, line.place)}
        metaTone={line.soon ? "warn" : "muted"}
        end={{ kind: "chevron" }}
        onPress={() => {
          goBack("/termine");
          router.push(eventHref(line.event.id));
        }}
      />
    </RowGroup>
  );
}
