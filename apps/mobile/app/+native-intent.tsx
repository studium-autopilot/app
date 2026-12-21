import { approvalTokenOf } from "@studium-autopilot/connector/client";
import { Platform } from "react-native";
import { CONNECTOR_ORIGIN } from "../src/services/connector/deps";
import { launchUrlArgs } from "../src/runtime/launchUrl";
import { replacedPath } from "../src/runtime/pages";
import { holdStartLink, routeOfLink } from "../src/runtime/startLink";

/**
 * Links from outside the app (`studiumautopilot://…`) to a page that is gone land where it went (`replacedPath`). A debug
 * build's start URL (`launchUrl.ts`) opens Heute: its arguments are read at start, and its route is opened after the first start.
 * On Android every link from outside, a tapped notification's too, is held and pushed by the root layout (`startLink.ts`). One
 * that starts the app opens Heute, and its page once the store is ready (R2-3): opened straight away, the guards sent it to the
 * first start before the store knew the student was set up, and from there to Heute. One that reaches the running app opens
 * nothing here (an empty path, which the router skips); the root layout pushes it over the page the student is on, its page
 * alone once the app's pages have shown: the router's own way went back to the pages and closed an open sheet, a half-written
 * mail with it (A8-2). The first start's link (Obsidian's answers, `useObsidianLink`) goes the router's way, as on iOS: its
 * parameters are read only by the screen the router opens with them, and before the student is set up the root layout opens none.
 * The connector's link to approve a sign-in (its universal link, App Link or the app's scheme, docs/connector.md › Approving in
 * the app) is held on every platform: its sheet is behind the same guards, and a lost one would leave the browser waiting.
 */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }): string {
  if (launchUrlArgs(path)) return "/";
  const approval = approvalRoute(path);
  if (approval !== null) {
    holdStartLink(approval);
    return initial ? "/" : "";
  }
  if (Platform.OS === "android" && !/^\/einrichtung(?:[/?#]|$)/.test(routeOfLink(path))) {
    holdStartLink(replacedPath(path));
    return initial ? "/" : "";
  }
  return replacedPath(path);
}

/** The approval sheet's route for the connector's link, or null for any other link; a path alone is read as the connector's. */
function approvalRoute(path: string): string | null {
  const token = approvalTokenOf(path.startsWith("/") ? `${CONNECTOR_ORIGIN}${path}` : path, CONNECTOR_ORIGIN);
  return token === null ? null : `/ki-bestaetigen?anfrage=${token}`;
}
