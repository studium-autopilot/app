import { router } from "expo-router";
import { useSnapshot } from "../../state/store";
import { openPageLink } from "../../ui/navigation";
import { eventHref, examPath } from "../model/events";
import { useNow } from "../model/useNow";
import { examsModel, listsExam } from "./datesModel";

/**
 * Opens an exam from outside Prüfungen (Heute's tile, strip and rows): its row on Prüfungen where the page lists it, else its
 * event page. Heute's next exam can lie past the last exam period or be one Prüfungen leaves out, and a link to a row the page
 * never draws left the student on Prüfungen without the exam.
 */
export function useOpenExam(): (id: string) => void {
  const { study } = useSnapshot();
  const { today } = useNow();
  return (id) => {
    if (listsExam(examsModel(study, today), id)) openPageLink(examPath(id));
    else router.push(eventHref(id));
  };
}
