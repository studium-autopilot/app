import { semesterOfDate, type IsoDate, type NextItem } from "@studium-autopilot/core";
import { router } from "expo-router";
import { useMemo } from "react";
import { loginLock } from "../../../runtime/loginLock";
import { openPage, openPageLink } from "../../../runtime/navigation";
import { shallowEqual, useActions, useSnapshotSelector, type AppSnapshot } from "../../../state/store";
import { useKindColour, useToast } from "../../../ui";
import { missingGroups } from "../../dates/groups";
import { sessionParams } from "../../dates/sessionRoute";
import { useOpenExam } from "../../dates/useOpenExam";
import { eventHref } from "../../model/events";
import { useModuleColour } from "../../model/modules";
import { useNow } from "../../model/useNow";
import { dataAge } from "../dataState";
import { useMissingData } from "../useDataState";
import { dayOf } from "./day";
import type { Day } from "./dayTypes";

/** `dayOf` over the store, once a minute, with the app's own ways behind its taps. */
export function useDay(): Day {
  const data = useSnapshotSelector(
    (s) => ({
      study: s.study,
      timetable: s.timetable,
      courseGroups: s.courseGroups,
      changes: s.timetableChanges,
      iliasChanges: s.documents.changes.length,
      newDocuments: s.documents.newFiles.length,
      cards: s.learning.due.new + s.learning.due.review + s.learning.due.learning,
      plan: s.plan,
      enrollments: s.enrollments,
      connections: s.connections,
    }),
    shallowEqual,
  );
  const { today, now, ms } = useNow();
  const missing = useMissingData();
  const moduleColour = useModuleColour();
  const examColour = useKindColour()("exam");
  const openExam = useOpenExam();
  const login = useLogin();
  const { connections } = data;
  const unsure = useUnsure(data.courseGroups, today);
  const item = useOpenItem();
  return dayOf({
    ...data,
    today,
    minute: now.minute,
    unsure,
    missing,
    login,
    age: dataAge(connections, ms, today),
    moduleColour,
    examColour,
    links: {
      item,
      exam: openExam,
      event: (id) => router.push(eventHref(id)),
      changes: () => router.push("/aenderungen"),
      documents: () => router.push("/unterlagen/neu"),
      exams: () => openPage("/pruefungen"),
      registration: () => openPageLink("/pruefungen"),
      plan: () => openPage("/lernplan"),
      cards: () => openPage("/karteikarten"),
    },
  });
}

/** The offers of each course whose group isn't known yet, by series: they count as one class (`nextUp`). */
export function useUnsure(courseGroups: AppSnapshot["courseGroups"], today: IsoDate): ReadonlyMap<string, string> {
  return useMemo(
    () =>
      new Map(
        missingGroups(courseGroups, semesterOfDate(today)).flatMap((course) =>
          course.offers.map((offer) => [offer.seriesId, course.key] as const),
        ),
      ),
    [courseGroups, today],
  );
}

/** Opens a class or an exam on its own page. */
export function useOpenItem(): (item: NextItem) => void {
  const openExam = useOpenExam();
  return (item) =>
    item.kind === "exam"
      ? openExam(item.exam.event.id)
      : router.push({ pathname: "/sitzung", params: sessionParams(item.session) });
}

/** The Uni-Login's card (`LoginCard`) as the designs draw it where nothing else is ahead: the same words and ways. */
function useLogin(): Day["login"] {
  const { uniLogin, putAway } = useSnapshotSelector(
    (s) => ({ uniLogin: s.connections.uniLogin, putAway: s.settings.loginCardPutAway }),
    shallowEqual,
  );
  const actions = useActions();
  const toast = useToast();
  const lock = loginLock(uniLogin);
  if (!lock || (lock === "none" && putAway)) return null;
  const refused = lock === "refused";
  return {
    refused,
    text: refused
      ? "Die Uni hat deinen Uni-Login abgelehnt."
      : "Dann stehen hier deine Vorlesungen, Abgaben und Unterlagen.",
    button: refused ? "Neu verbinden" : "Uni-Login eintragen",
    open: () => router.push("/uni-login"),
    later: refused
      ? null
      : () => {
          void actions.settings.putAwayLoginCard();
          toast({ text: "Jederzeit unter Einstellungen › Uni-Login." });
        },
  };
}
