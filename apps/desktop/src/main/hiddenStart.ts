/**
 * The app without a window (docs/desktop.md › Refresh while closed): Windows' timed task starts it, the page refreshes, the app
 * quits. The student opening the app meanwhile waits for none of it: the window shows at once, and the app stays.
 */

/** The page's rounds end after 8 minutes (`services/backgroundRounds.ts`); a page that hangs is over soon after. */
const LIMIT_MS = 10 * 60_000;

export interface HiddenStartDeps {
  /** Shows the window and brings it to the front. */
  show(): void;
  /** Tells the page that the student is there. */
  tellPage(): void;
  quit(): void;
  /** Starts the app again once this one has ended. */
  startAgain(): void;
}

export interface HiddenStart {
  /** No window yet. */
  hidden(): boolean;
  /** The student opens the app: from the Start menu, or by a click on a notification. */
  open(): void;
  /** The page's refresh is over. */
  done(): void;
}

export function hiddenStart(background: boolean, deps: HiddenStartDeps): HiddenStart {
  let state: "hidden" | "open" | "ending" = background ? "hidden" : "open";
  const end = () => {
    if (state !== "hidden") return;
    state = "ending";
    deps.quit();
  };
  const limit = background ? setTimeout(end, LIMIT_MS) : undefined;
  return {
    hidden: () => state !== "open",
    open() {
      // Closing takes a moment (its uploads, its files), and nothing shows a window any more.
      if (state === "ending") return deps.startAgain();
      if (state === "hidden") {
        state = "open";
        clearTimeout(limit);
        deps.tellPage();
      }
      deps.show();
    },
    done: end,
  };
}
