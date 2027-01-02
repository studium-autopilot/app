import { router, type Href } from "expo-router";
import { Platform } from "react-native";

/**
 * Opens a page from the ≡ menu. Heute is where the app starts, so it goes back there. On iOS and the web any other page moves to
 * the top of the history: back leads to where the student came from, and no page sits in the history twice. On Android a page
 * sits straight on Heute, so back goes to Heute and back there leaves the app, Android's rule for top-level pages; react-native-
 * screens' Android stack also froze on the second page moved to the top (review A1-1).
 */
export function openPage(href: string) {
  const android = Platform.OS === "android";
  if ((android || href === "/") && router.canDismiss()) router.dismissAll();
  if (href === "/") return;
  router.push(href as Href, android ? undefined : { dangerouslySingular: true });
}

/**
 * ≡'s row of the page that is open, which goes to its top (`usePageTop`). A page a link opened is opened anew, as ≡'s own, without
 * the way back; so is any page on iOS and the web, where that keeps the page and replaces its parameters: a topic or a mail chosen
 * beside the list goes, and a window turned narrow shows the list again. Android would build the page again and lose what the
 * student set on it, Termine's month, so there only that choice goes.
 */
export function openAgain(href: string, fromLink: boolean) {
  if (Platform.OS !== "android" || fromLink) openPage(href);
  else router.setParams({ thema: undefined, uid: undefined, ordner: undefined });
}

/**
 * Opens a ≡ page from a link inside another page (Prüfungen's "Prüfungsamt und Hörsäle" to Kontakte & Orte). On Android a plain
 * push, as every content link there: back returns to the page the link is on, not to Heute (A120). iOS and the web open it as
 * from ≡, where back leads there too. `von=link` gives its head the way back (`useOpenedOver`).
 */
export function openPageLink(href: string) {
  const link = `${href}${href.includes("?") ? "&" : "?"}von=link`;
  if (Platform.OS === "android") router.push(link as Href);
  else openPage(link);
}

/**
 * Back, or where a screen opened without a history (a link from outside, a restored window, the Windows app's reload) belongs:
 * `router.back()` with nothing to go back to did nothing, and the student sat on a sheet with no way out.
 */
export function goBack(fallback: string = "/") {
  if (router.canGoBack()) router.back();
  else router.replace(fallback as Href);
}
