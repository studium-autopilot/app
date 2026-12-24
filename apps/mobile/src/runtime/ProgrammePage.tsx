import { isOtherProgramme } from "@studium-autopilot/core";
import { useFocusEffect } from "expo-router";
import { useCallback, type ComponentType } from "react";
import { useSnapshotSelector } from "../state/store";
import { openPage } from "./navigation";

/**
 * A page only the student's programme's regulations fill (`pages.ts` › PROGRAMME_PAGES, and a module's pages). While the app
 * doesn't have the programme, ≡ leaves it out, and a link that still leads there (a widget, a deep link, another device's
 * notification) opens Heute instead of a page with nothing in it.
 */
export function programmePage<P extends object>(Screen: ComponentType<P>): ComponentType<P> {
  function ProgrammePage(props: P) {
    const other = useSnapshotSelector((s) => isOtherProgramme(s.study.profile));
    return other ? <ToToday /> : <Screen {...props} />;
  }
  return ProgrammePage;
}

/** Leads to Heute whenever the page comes into view: a redirect put a second Heute over the first where the link was on Heute. */
function ToToday() {
  useFocusEffect(useCallback(() => openPage("/"), []));
  return null;
}
