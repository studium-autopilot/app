import { approvalTokenOf } from "@studium-autopilot/connector/client";
import { CONNECTOR_ORIGIN } from "../services/connector/deps";
import { replacedPath } from "./pages";
import { holdStartLink, routeOfLink } from "./startLink";

/**
 * Holds a link from outside (`startLink.ts`) for the root layout to open; false for one the router may open its own way. Held on
 * every platform: the connector's link to approve a sign-in (its universal link, App Link or the app's scheme, docs/connector.md),
 * because its sheet is behind the first start's guards and a lost one would leave the browser waiting. `everyPage` holds the others
 * too, as Android and Windows need it, each where a page that is gone went (`replacedPath`); never the first start, which has guards
 * of its own.
 */
export function holdOutsideLink(link: string, everyPage: boolean): boolean {
  const approval = approvalRoute(link);
  if (approval === null && (!everyPage || /^\/einrichtung(?:[/?#]|$)/.test(routeOfLink(link)))) return false;
  holdStartLink(approval ?? replacedPath(link));
  return true;
}

/** The approval sheet's route for the connector's link, or null for any other link; a path alone is read as the connector's. */
function approvalRoute(link: string): string | null {
  const token = approvalTokenOf(link.startsWith("/") ? `${CONNECTOR_ORIGIN}${link}` : link, CONNECTOR_ORIGIN);
  return token === null ? null : `/ki-bestaetigen?anfrage=${token}`;
}
