/** What a deck's page says of its module's exam: when it is and what that changes for the cards. */
import type { IsoDate } from "@studium-autopilot/core";
import type { DeckExam } from "../../state/learning";
import { distance, pastDate, shortDate } from "../../ui/text";

/** `perDay`: the new cards a day the student's own limits leave a module. */
export function deckExamText(exam: DeckExam, perDay: number, today: IsoDate): string {
  if (exam.over)
    return exam.date ? `Die Prüfung am ${pastDate(exam.date, today)} ist vorbei.` : "Das Modul ist abgeschlossen.";
  const when = `${shortDate(exam.date, today)}, ${distance(exam.date, today)}.`;
  const day =
    exam.date === today && !exam.estimated
      ? "Prüfung heute."
      : `Prüfung ${exam.estimated ? "voraussichtlich ab" : "am"} ${when}`;
  if (exam.newPerDay === null)
    return exam.tooMany ? `${day} Auch mit ${perDay} neuen Karten am Tag siehst du bis dahin nicht mehr alle.` : day;
  return exam.tooMany
    ? `${day} Bis dahin kommen ${exam.newPerDay} neue Karten am Tag statt ${perDay}, und trotzdem siehst du nicht mehr alle.`
    : `${day} Damit du vorher alle Karten siehst, kommen ${exam.newPerDay} neue am Tag statt ${perDay}.`;
}
