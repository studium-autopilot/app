/**
 * `web-shot.mjs --back` and `--link`: what the student's back gesture does, `router.back()`, and what a link from outside does
 * while the app runs, both called in the page.
 *
 * On iOS the edge swipe pops the top page of the stack, which is what `router.back()` does: it queues `GO_BACK` on expo-router's
 * routing queue, and `router.canGoBack()` asks the navigation container. The browser's Back is not the same on web: expo-router
 * restores the state it saved with the previous browser entry, so after ≡ moved a page to the top of the history (`openPage`,
 * `dangerouslySingular`) it lands where the stack no longer has a page. A link (`studiumautopilot://…`) that reaches the running
 * app goes through `+native-intent.tsx` and then expo-router's native listener (`fork/useLinking.native.js`), which queues
 * `NAVIGATE_TO_HREF` with the link's path; the same reducer handles it on web. The router is a module of the bundle, out of the
 * page's reach, so this finds the two objects it uses in React's tree: the routing queue's context value and the container's ref.
 */

/**
 * Runs in the page: the routing queue's `enqueue` and the navigation container's ref, found in React's fibers under `#root`;
 * then, without a `link`, `GO_BACK` when the container can go back, and with one (a path such as `/einrichtung?von=obsidian`)
 * the intent the native link listener queues; with `{ push: href }` what `router.push(href)` queues (the shot server opening a
 * route the way the app's `-saRoute` does, `shot-route.mjs`). Self-contained (Playwright sends its source). Resolves to `went`,
 * `nothing` (nothing to go back to) or `unreachable` (no router found: the app's root changed).
 */
export function routerInPage(link = null) {
  const container = globalThis.document.getElementById("root");
  const key = container && Object.keys(container).find((name) => name.startsWith("__reactContainer$"));
  if (!key) return "unreachable";
  const isFunctions = (object, names) => object !== null && typeof object === "object" && names.every((name) => typeof object[name] === "function");
  let queue = null;
  let ref = null;
  const pending = [container[key]];
  for (let seen = 0; pending.length > 0 && seen < 50_000 && !(queue && ref); seen++) {
    const fiber = pending.pop();
    if (!fiber) continue;
    const value = fiber.memoizedProps?.value;
    if (!queue && isFunctions(value, ["enqueue", "dequeue", "setTransitionMode"])) queue = value;
    for (const candidate of [fiber.ref, fiber.memoizedProps?.ref]) {
      if (!ref && isFunctions(candidate, ["canGoBack", "getRootState", "goBack", "isReady"])) ref = candidate;
    }
    pending.push(fiber.sibling, fiber.child);
  }
  if (!queue || !ref) return "unreachable";
  if (link !== null && typeof link === "object") {
    // Exactly expo-router's `pushImpl` → `linkToImpl` for a string href.
    queue.enqueue({ type: "NAVIGATE_TO_HREF", payload: { href: link.push, options: { event: "PUSH" } } });
    return "went";
  }
  if (link !== null) {
    // Exactly what expo-router's native listener queues for a link while the app runs.
    queue.enqueue({ type: "NAVIGATE_TO_HREF", payload: { href: link, originalHref: link, options: { event: "NAVIGATE", __internal__popToNavigator: true } } });
    return "went";
  }
  if (!ref.isReady() || !ref.canGoBack()) return "nothing";
  // Exactly `router.back()` (expo-router's `goBackImpl`): GO_BACK, handled by the focused navigator.
  queue.enqueue({ type: "ACTION", payload: { action: { type: "GO_BACK" } } });
  return "went";
}

/** The page's path before the step, for the failure line. */
const pathOf = (page) => new URL(page.url()).searchParams.get("saRoute") ?? new URL(page.url()).pathname;

/**
 * The step: goes back, or throws saying why it can't. An open dialog (≡, an alert, an action sheet, a menu: `dialogs`) is no
 * page, and the swipe never reaches the page under it; `router.back()` would, so the step refuses instead. A sheet is a page.
 */
export async function back(page, { dialogs }) {
  if ((await page.locator(dialogs).filter({ visible: true }).count()) > 0) {
    throw new Error("a dialog is open (≡, an alert, an action sheet or a menu): the back swipe doesn't reach the page under it");
  }
  const path = await page.evaluate(() => globalThis.location.pathname);
  const result = await page.evaluate(routerInPage, null);
  if (result === "nothing") {
    throw new Error(`nothing to go back to: ${path} is the first page of the history (the back swipe does nothing there)`);
  }
  if (result === "unreachable") throw new Error(`expo-router's routing queue is not reachable in the page (${pathOf(page)}): see scripts/web-back.mjs`);
}

/**
 * The --link step: a link from outside reaching the running app (a path, `/einrichtung?von=obsidian&v=1`). A link while the app
 * starts is the page's own URL (`--no-demo --route`).
 */
export async function link(page, path) {
  if ((await page.evaluate(routerInPage, path)) === "unreachable") {
    throw new Error(`expo-router's routing queue is not reachable in the page (${pathOf(page)}): see scripts/web-back.mjs`);
  }
}
