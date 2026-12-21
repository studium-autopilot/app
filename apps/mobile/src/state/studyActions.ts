/**
 * The study data's actions: profile, module states and own courses, dates (their states, own events, hidden series, followed
 * groups, hidden topics, the chosen group), to-dos, "Fehlt etwas?" and "Mein Studiengang fehlt". `createAppStore` spreads them
 * into its actions; an action on dates goes through `actOnDates`, so reminders and widgets follow at once.
 */
import { sendSuggestion, type PostJson } from "@studium-autopilot/core";
import { askForProgramme } from "../services/programmeRequest";
import * as study from "../services/studyActions";
import type { Act } from "./learningActions";
import type { AppActions } from "./store";

type StudyActions = Pick<
  AppActions,
  | "updateProfile"
  | "choosePo"
  | "chooseFamily"
  | "chooseParts"
  | "answerFirstStart"
  | "followFirstStart"
  | "sendSuggestion"
  | "askForProgramme"
  | "setModuleState"
  | "saveOwnCourse"
  | "deleteOwnCourse"
  | "setEventState"
  | "addOwnEvent"
  | "updateOwnEvent"
  | "deleteOwnEvent"
  | "setSeriesHidden"
  | "followGroup"
  | "hideTopic"
  | "chooseGroup"
  | "addTodo"
  | "setTodoDone"
  | "deleteTodo"
>;

export function studyActions(
  act: Act,
  actOnDates: Act,
  suggestions: { postJson?: PostJson; appVersion: string },
): StudyActions {
  const { postJson, appVersion } = suggestions;
  return {
    updateProfile: actOnDates((r, patch) => study.writeProfile(r, patch, "edit")),
    choosePo: actOnDates((r, po) => study.choosePo(r, po)),
    chooseFamily: actOnDates((r, family) => study.chooseFamily(r, family)),
    chooseParts: actOnDates((r, head, parts) => study.chooseParts(r, head, parts)),
    answerFirstStart: actOnDates((r, patch) => study.writeProfile(r, patch, "firstStart")),
    followFirstStart: actOnDates((r, from, to) => study.followFirstStart(r, from, to)),
    // The demo's world is invented (App Review, screenshots): what is typed there never reaches our inbox, as its
    // "Mein Studiengang fehlt" doesn't (`programmeRequest.ts`).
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
    chooseGroup: actOnDates((r, courseKey, seriesId) => study.chooseGroup(r, courseKey, seriesId)),
    addTodo: act((r, input) => study.addTodo(r, input)),
    setTodoDone: act((r, id, done) => study.setTodoDone(r, id, done)),
    deleteTodo: act((r, id) => study.deleteTodo(r, id)),
  };
}
