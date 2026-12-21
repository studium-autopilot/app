/**
 * Pull to refresh's indicator, as phases (`usePull` drives them, `Screen` draws them). The spinner follows the student's pull, not
 * every refresh: a refresh that starts on its own (after sign-in, in the background) would otherwise push the page down and leave
 * it there.
 *
 * A page whose refresh shows in the sync note (`noted`: ILIAS and Alma, `useRefresh`) only answers the finger: the note is up from
 * the refresh's start, and the spinner folds `PULL_HOLD_MS` after it came, or as the refresh ends. Its progress, its ending and a failure
 * are the note's to show, in one place (Philip, 14.12.). A catch-up of hundreds of files never holds the page down (Philip, 24.11.).
 *
 * A page with a refresh of its own (the Mensa, the Postfach) has no note: the spinner runs until the refresh ends, and when nothing
 * came (`RefreshOutcome` "failed") it turns into a red cross where it spun, VoiceOver says so once, and after 2 s the page springs
 * back with what it had; the page says why in words.
 */
import { ICON } from "../tokens/iconSize";

/** Result reported back by a pull-to-refresh handler (`Screen.onRefresh`). */
export type PullOutcome = "done" | "partial" | "failed";

export type PullPhase = "idle" | "spinning" | "failed" | "closing";

export type PullEvent =
  | { kind: "pulled" }
  /** The spinner held long enough on a `noted` page: the sync note shows the rest. */
  | { kind: "held" }
  /**
   * `noted`: the sync note showed this pull's refresh and tells its ending, a failure too. A pull on a noted page whose note never
   * came (it waited for a run that threw, or joined one that had ended) isn't: its spinner answers as on a page without a note.
   */
  | { kind: "ended"; outcome: PullOutcome | "threw"; noted: boolean }
  | { kind: "elapsed" };

/** How long a phase lasts before `elapsed`: the cross 2 s; after the page sprang back the spinner stays clear a moment longer. */
export const PULL_PHASE_MS: Readonly<Partial<Record<PullPhase, number>>> = { failed: 2000, closing: 600 };

/**
 * How long a `noted` page's spinner stays: long enough to be seen as the answer to the pull while the note rises beside the menu
 * button, short enough that the page is back before the eye moves there.
 */
export const PULL_HOLD_MS = 600;

/**
 * Whether a spinning pull starts its hold now (`PULL_HOLD_MS`, then `held`): only on a `noted` page and only once the note is up
 * (`noteUp`), so a pull that waits for a run to end first keeps its spinner. Any other phase ends the hold.
 */
export function pullHolds(phase: PullPhase, noted: boolean, noteUp: boolean): boolean {
  return noted && noteUp && phase === "spinning";
}

/** What VoiceOver says when the cross comes; the cross itself is hidden from it. */
export const PULL_FAILED_TEXT = "Aktualisieren fehlgeschlagen";

/**
 * The band UIRefreshControl holds open above the page while it refreshes, and draws its spinner in the middle of (60 pt; the
 * web stand-in draws the same). Not measured on iOS 26.
 */
export const PULL_BAND = 60;

/** The cross's size: the system spinner's (20 pt), a header action's. */
export const PULL_MARK = ICON.bar;

export function nextPullPhase(phase: PullPhase, event: PullEvent): PullPhase {
  switch (event.kind) {
    case "pulled":
      return "spinning";
    case "held":
      return phase === "spinning" ? "idle" : phase;
    case "ended":
      if (phase !== "spinning") return phase;
      if (event.noted) return "idle";
      // A refresh that threw left the old state too: nothing came.
      return event.outcome === "failed" || event.outcome === "threw" ? "failed" : "idle";
    case "elapsed":
      return phase === "failed" ? "closing" : phase === "closing" ? "idle" : phase;
  }
}

/**
 * The native control in a phase: `refreshing` holds the band open; during the cross and the spring back the spinner is drawn
 * clear (iOS draws it in the tint), so only the cross is seen in its place and the spinner never flashes as iOS folds it away.
 * A partial refresh ends as a full one does: the spinner goes, the page's line names what stayed old.
 */
export function pullControl(phase: PullPhase): { refreshing: boolean; spinnerClear: boolean; cross: boolean } {
  return {
    refreshing: phase === "spinning" || phase === "failed",
    spinnerClear: phase === "failed" || phase === "closing",
    cross: phase === "failed",
  };
}

/**
 * Where the cross's centre lies from the top of the page's content container: the middle of the band above the content's start.
 * `contentTop` is `Screen`'s offset of that container (a negative one is a margin that lifts it, so the band lies lower in it).
 */
export function pullMarkCentre(contentTop: number): number {
  return -PULL_BAND / 2 - Math.min(0, contentTop);
}
