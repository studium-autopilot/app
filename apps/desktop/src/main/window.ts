/**
 * The app's one window. The page is the web export and gets no Node: `contextIsolation`, no `nodeIntegration`, the renderer
 * sandboxed, and only the preload's named calls (`preload/preload.ts`). It never leaves its own origin: links to the university or
 * elsewhere open in the student's browser, other navigations and new windows are refused, and no permission (camera,
 * notifications, …) is granted.
 */
import type { BrowserWindowConstructorOptions, Event as ElectronEvent, WebContents } from "electron";
import { APP_ORIGIN } from "./protocol";

/** The window's least width at 100 %: the narrowest the screens are laid out for, and more at a larger size (`zoom.ts`). */
export const MIN_WIDTH = 380;

/**
 * `zoomFactor`: the page's size until the student sets one (`zoom.ts`). `devTools`: only a build that takes launch switches (`launch.ts`)
 * can open them; the release's page has none.
 */
export function windowOptions(preload: string, zoomFactor: number, devTools = false): BrowserWindowConstructorOptions {
  return {
    width: 1200,
    height: 820,
    minWidth: MIN_WIDTH,
    minHeight: 560,
    title: "Studium Autopilot",
    backgroundColor: "#ffffff",
    show: false,
    webPreferences: {
      preload,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
      navigateOnDragDrop: false,
      spellcheck: false,
      zoomFactor,
      devTools,
    },
  };
}

/** True for an address of the app itself; everything else the window refuses. */
export const isAppUrl = (url: string): boolean => url === APP_ORIGIN || url.startsWith(`${APP_ORIGIN}/`);

/**
 * A web link as the URL parser reads it, with the schemes given: no space or control character anywhere in it (Windows hands the
 * text to a program, which may split it), no user name or password, a host.
 */
function webLink(url: string, schemes: readonly string[]): boolean {
  if (
    typeof url !== "string" ||
    [...url].some((character) => character <= " " || (character >= "\u007f" && character <= "\u009f"))
  )
    return false;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  return (
    schemes.includes(parsed.protocol) && parsed.hostname !== "" && parsed.username === "" && parsed.password === ""
  );
}

/** https links the student follows: to the system browser, never inside the app. */
export const isWebLink = (url: string): boolean => webLink(url, ["https:"]);

/** A link the page opens on purpose may be plain http too (a mail's link, as the iPhone opens it): to the browser as well. */
const isOpenedWebLink = (url: string): boolean => webLink(url, ["https:", "http:"]);

/**
 * A contact's "E-Mail": `mailto:` and one address, nothing after it (no `?attach=` or `?body=`), to the student's mail program; never
 * one starting with `-` or `.`, which a mail program started with it could read as a switch.
 */
const isMailLink = (url: string): boolean => /^mailto:[\w+][\w.+-]*@[\w][\w.-]*$/i.test(url);

/** A contact's "Anrufen" (`tel:` and digits, `contactText.ts#telUrl`): to Windows' program for calls, if the PC has one. */
const isPhoneLink = (url: string): boolean => /^tel:\+?\d{3,20}$/.test(url);

/**
 * The page's new windows (react-native-web's `Linking.openURL` asks for one, `web-shims/react-native/openUrl.js`) never open
 * inside the app: a web link goes to the student's browser, a mail address to their mail program and a phone number to the
 * program for calls through `openExternal`
 * (Electron's `shell.openExternal`: Windows' program for the scheme), everything else is refused. A failure there (no program
 * for the scheme) is the student's PC's, and changes nothing in the app.
 */
export function openOutside(
  openExternal: (url: string) => Promise<void>,
): (details: { url: string }) => { action: "deny" } {
  return ({ url }) => {
    if (isOpenedWebLink(url) || isMailLink(url) || isPhoneLink(url)) void openExternal(url).catch(() => undefined);
    return { action: "deny" };
  };
}

/**
 * Where a navigation the page starts goes: it stays for the app's own pages, a web link opens in the browser, anything else is
 * refused. In a build that takes no launch switches (`launch.ts`), an app page with a query is refused too: the web harness's
 * switches (`?saDemo=…`, `?saDate=…`, `?saNetwork=…`) are read from the page's address, and only `--sa-query` may set them.
 */
export type Navigation = "stay" | "browser" | "refuse";

export function navigationOf(url: string, switches: boolean): Navigation {
  if (isAppUrl(url)) return switches || !url.includes("?") ? "stay" : "refuse";
  return isWebLink(url) ? "browser" : "refuse";
}

/** What of a window's `webContents` `guardContents` sets up. */
export type GuardedContents = Pick<WebContents, "on" | "setWindowOpenHandler">;

/**
 * Keeps the page on its origin: a navigation the page starts (`will-navigate`) as `navigationOf` says, a redirect of one
 * (`will-redirect`) only within the app's own pages, never a `<webview>` (`will-attach-webview`, also off in `windowOptions`), and
 * a new window only outside the app (`openOutside`).
 */
export function guardContents(
  contents: GuardedContents,
  switches: boolean,
  openExternal: (url: string) => Promise<void>,
): void {
  contents.on("will-navigate", (event: ElectronEvent, url: string) => {
    const to = navigationOf(url, switches);
    if (to === "stay") return;
    event.preventDefault();
    if (to === "browser") void openExternal(url).catch(() => undefined);
  });
  // A redirect never opens anything: whatever led there is the app's own page or was refused.
  contents.on("will-redirect", (event: ElectronEvent, url: string) => {
    if (navigationOf(url, switches) !== "stay") event.preventDefault();
  });
  contents.on("will-attach-webview", (event: ElectronEvent) => event.preventDefault());
  contents.setWindowOpenHandler(openOutside(openExternal));
}
