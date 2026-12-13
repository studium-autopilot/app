/**
 * The screen catalog of `shot.mjs`: every screen, sheet and dialog of the app by a name, with the web-shot arguments that reach
 * it in the demo (`--route`, steps), so an agent asks for `modul-menue` instead of working out the taps. All on the demo's
 * reference day at 10:00 (`SCREEN_PAGE`), so two runs (before and after a change) show the same data; a screen whose lines hang
 * on the hour sets its own --time. Viewport, dark and the like come from the run.
 *
 * Each entry: `id` (lower case, dashes), `area` (an area of `.claude/skills/verify-app/areas.md`), `what` (one line), `args`,
 * and `viewports` for a screen only some layouts have (a run shoots it on those of its viewports, else skips it).
 * A screen that needs taps checks where it landed (`--expect`), so a renamed button fails its shot instead of shooting the wrong
 * screen. `screens.test.mjs` checks the entries.
 */
import { monday } from "./journeys-args.mjs";
import { SETTINGS_SCREENS } from "./screens-settings.mjs";
import { STUDY_SCREENS } from "./screens-study.mjs";

export const SCREEN_PAGE = monday("10:00");

export const SCREENS = [...STUDY_SCREENS, ...SETTINGS_SCREENS];

/** The screens one word names: `area:<area>` that area's, else the screen with that id, else the area's of that name. */
const picks = (word) => {
  const area = /^area:(.+)$/.exec(word)?.[1];
  if (area !== undefined) return SCREENS.filter((s) => s.area === area);
  const screen = SCREENS.filter((s) => s.id === word);
  return screen.length > 0 ? screen : SCREENS.filter((s) => s.area === word);
};

/** The screens named by `words` (ids, areas or `all`) in catalog order, or `{ error }` naming a word that is neither. */
export function pickScreens(words) {
  if (words.includes("all")) return { screens: SCREENS };
  const unknown = words.filter((word) => picks(word).length === 0);
  if (unknown.length > 0) return { error: `no screen or area ${unknown.join(", ")} (node scripts/shot.mjs --list)` };
  const chosen = new Set(words.flatMap(picks));
  return { screens: SCREENS.filter((s) => chosen.has(s)) };
}
