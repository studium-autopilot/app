/**
 * Opening a route in an app that already runs (a warm page of the shot server, on Heute) the way the app opens `-saRoute` /
 * `saRoute` at launch (`apps/mobile/app/_layout.tsx`): `deepLinkStack`'s screens pushed one by one, 650 ms apart, then the
 * animation's 650 ms and the 400 ms the app waits before it signals ready. A shot of a warm page is then the shot a cold load
 * of the same address takes, without the 2–4 s the load and the demo's first refresh cost.
 *
 * The stack is `deepLinkStack`'s rule (`apps/mobile/src/ui/pages.ts`), held equal by `shot-route.test.mjs`. A link to a removed
 * page, which the app rewrites first (`replacedPath`), is not opened warm: the server loads it cold.
 */
import { routerInPage } from "./web-back.mjs";

/** The pages ≡ lists (`PAGES` and `SETTINGS_PAGE`): a detail under one opens on top of it. */
const TOP_PAGES = new Set(["/termine", "/pruefungen", "/anmeldungen", "/studium", "/lernplan", "/karteikarten", "/postfach", "/mensa", "/kontakte", "/einstellungen"]);

/** `_layout.tsx`'s gap between two pushes, which is also how long one takes to animate in. */
const PUSH_GAP = 650;
/** `_layout.tsx`'s wait between the route opened and `data-sa-ready`. */
const READY_DELAY = 400;

/** Whether the app takes `route` as it is: no scheme, no link to a page `replacedPath` rewrites. */
export const warmable = (route) =>
  /^\/(?:[^/]|$)/.test(route) &&!/^\/(?:stundenplan(?:[/?#]|$)|unterlagen\/?(?:[?#]|$)|unterlagen\/kursseite|unterlagen\/module(?::|%3A))/i.test(route);

/** The screens to push after Heute for `route` (a warmable one), as `deepLinkStack` returns them. */
export function stackFor(route) {
  const path = route.split("?")[0];
  const [first, second] = path.split("/").filter(Boolean);
  if (!first) return [];
  return second && TOP_PAGES.has(`/${first}`) ? [`/${first}`, route] : [route];
}

/** Opens `route` in the running app on `page`, as its launch would; throws when the router isn't reachable. */
export async function openRoute(page, route) {
  const stack = stackFor(route);
  for (const [i, href] of stack.entries()) {
    if (i > 0) await page.waitForTimeout(PUSH_GAP);
    if ((await page.evaluate(routerInPage, { push: href })) === "unreachable") {
      throw new Error(`expo-router's routing queue is not reachable in the page: see scripts/web-back.mjs`);
    }
  }
  if (stack.length > 0) await page.waitForTimeout(PUSH_GAP + READY_DELAY);
}
