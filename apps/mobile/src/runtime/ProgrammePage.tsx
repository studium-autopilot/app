import { isOtherProgramme } from "@studium-autopilot/core";
import { useFocusEffect } from "expo-router";
import { useRoute } from "expo-router/react-navigation";
import { useCallback, useEffect, type ComponentType } from "react";
import { useSnapshotSelector } from "../state/store";
import { leavePage } from "./navigation";

/**
 * A page only the student's programme's regulations fill (`pages.ts` › PROGRAMME_PAGES, and a module's pages). While the app
 * doesn't have the programme, Mehr and the sidebar leave it out, and a link that still leads there (a widget, a deep link, another device's
 * notification) opens Heute instead of a page with nothing in it.
 */
export function programmePage<P extends object>(Screen: ComponentType<P>): ComponentType<P> {
  function ProgrammePage(props: P) {
    const other = useSnapshotSelector((s) => isOtherProgramme(s.study.profile));
    return other ? <ToToday /> : <Screen {...props} />;
  }
  return ProgrammePage;
}

/**
 * Leads to Heute whenever the page comes into view: a redirect put a second Heute over the first where the link was on Heute. A
 * page opened over a tab's own one also leaves its tab, at once: the tab keeps its place, and it led to Heute instead of Studium
 * for good once the programme was changed with a module open there.
 */
function ToToday() {
  const { key } = useRoute();
  useEffect(() => leavePage(key, false), [key]);
  useFocusEffect(useCallback(() => leavePage(key, true), [key]));
  return null;
}
