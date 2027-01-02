/**
 * The study data's actions: onboarding completion, profile, module states and own courses, dates, to-dos, timetable change marks,
 * "Fehlt etwas?" and "Mein Studiengang fehlt". An action on dates goes through `actOnDates`, so reminders and widgets follow at once.
 */
import { sendSuggestion, type PostJson } from "@studium-autopilot/core";
import { markTimetableChangesSeen } from "../services/changes";
import { askForProgramme } from "../services/programmeRequest";
import type { Runtime } from "../services/runtime";
import * as study from "../services/studyActions";
import type { Act } from "./learningActions";
import type { StudyActions } from "./study";

export function studyActions(
  act: Act,
  actOnDates: Act,
  deps: { postJson?: PostJson; appVersion: string; onOnboarded(r: Runtime): void },
): StudyActions {
  const { postJson, appVersion, onOnboarded } = deps;
  return {
    completeOnboarding: act(async (r, input) => {
      // Demo mode, entered from the first start's login sheet, has already set up the demo student; the sheet then closes
      // with the first-start answers, which must not replace the demo profile.
      if (r.user.onboarded) return;
      await study.completeFirstStart(r, input.studyStart, input.track);
      onOnboarded(r);
    }),
    updateProfile: actOnDates((r, patch) => study.writeProfile(r, patch, "edit")),
    choosePo: actOnDates((r, po) => study.choosePo(r, po)),
    choosePartPo: actOnDates((r, partIndex, po) => study.choosePartPo(r, partIndex, po)),
    chooseFamily: actOnDates((r, family) => study.chooseFamily(r, family)),
    chooseParts: actOnDates((r, head, parts) => study.chooseParts(r, head, parts)),
    answerFirstStart: actOnDates((r, patch) => study.writeProfile(r, patch, "firstStart")),
    followFirstStart: actOnDates((r, from, to) => study.followFirstStart(r, from, to)),
    // The demo's world is invented (App Review, screenshots): what is typed there never reaches our inbox.
    sendSuggestion: act(async (r, input) => {
      if (r.device.demo) return { kind: "sent" };
      return postJson ? sendSuggestion(postJson, { ...input, appVersion }) : { kind: "offline" };
    }),
    askForProgramme: act((r, programme) => askForProgramme(r, programme)),
    setModuleState: actOnDates((r, code, patch) => study.setModuleState(r, code, patch)),
    saveOwnCourse: act((r, id, input) => study.saveOwnCourse(r, id, input)),
    deleteOwnCourse: act((r, id) => study.deleteOwnCourse(r, id)),
    setEventState: actOnDates((r, eventId, patch) => study.setEventState(r, eventId, patch)),
    addOwnEvent: actOnDates((r, input) => study.saveOwnEvent(r, null, input)),
    updateOwnEvent: actOnDates(async (r, id, input) => void (await study.saveOwnEvent(r, id, input))),
    deleteOwnEvent: actOnDates((r, id) => study.deleteOwnEvent(r, id)),
    setSeriesHidden: actOnDates((r, seriesId, hidden) => study.setSeriesHidden(r, seriesId, hidden)),
    followGroup: actOnDates((r, groupId, follows) => study.setGroupFollowed(r, groupId, follows)),
    hideTopic: actOnDates((r, topic, hidden) => study.setTopicHidden(r, topic, hidden)),
    chooseGroup: actOnDates((r, courseKey, seriesId, ilias) => study.chooseGroup(r, courseKey, seriesId, ilias)),
    addTodo: act((r, input) => study.addTodo(r, input)),
    setTodoDone: act((r, id, done) => study.setTodoDone(r, id, done)),
    deleteTodo: act((r, id) => study.deleteTodo(r, id)),
    markTimetableChangesSeen: act((r, ids) => markTimetableChangesSeen(r, ids)),
  };
}
