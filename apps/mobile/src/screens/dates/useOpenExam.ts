import { router } from "expo-router";
import { useSnapshotSelector } from "../../state/store";
import { openPageLink } from "../../runtime/navigation";
import { eventHref } from "../model/events";
import { useNow } from "../model/useNow";
import { examLink, examsModel } from "./datesModel";

/** Opens an exam from outside Prüfungen (Heute's tile, strip and rows) where `examLink` says. */
export function useOpenExam(): (id: string) => void {
  const study = useSnapshotSelector((s) => s.study);
  const { today } = useNow();
  return (id) => {
    const link = examLink(examsModel(study, today), id);
    if (link.kind === "row") openPageLink(link.path);
    else router.push(eventHref(link.id));
  };
}
