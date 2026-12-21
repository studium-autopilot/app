import { isOtherProgramme } from "@studium-autopilot/core";
import { Redirect } from "expo-router";
import type { ComponentType } from "react";
import { useSnapshotSelector } from "../state/store";

/**
 * A page only the student's programme's regulations fill (`pages.ts` › PROGRAMME_PAGES, and a module's pages). While the app
 * doesn't have the programme, ≡ leaves it out, and a link that still leads there (a widget, a deep link, another device's
 * notification) opens Heute instead of a page with nothing in it.
 */
export function programmePage<P extends object>(Screen: ComponentType<P>): ComponentType<P> {
  function ProgrammePage(props: P) {
    const other = useSnapshotSelector((s) => isOtherProgramme(s.study.profile));
    if (other) return <Redirect href="/" />;
    return <Screen {...props} />;
  }
  return ProgrammePage;
}
