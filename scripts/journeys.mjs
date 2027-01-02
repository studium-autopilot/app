/**
 * The journey suite's manifest (`web-journeys.mjs` runs it, `pnpm run journeys`): the main user journeys, each a
 * web-shot run with checks. `area` names an area in `.claude/skills/verify-app/areas.md` (e.g. `heute`), `covers` the
 * sub-features it proves, `args` web-shot's page options and steps as written on its command line (an array: no
 * shell quoting, no Git Bash path rewriting), always with --date and --time and at least one check.
 *
 * Write checks a student would read: titles and lines, not counts that the next central data update changes (prefer "Abgabe
 * Übungsblatt 4" to "Fristen 12") unless the count is the point. Never a toast as the only proof (4 s, a busy page eats it). Keep
 * --time at least 5 min from a boundary the screen shows ("jetzt bis 12:00"): the clock runs on. After a step that opens another
 * screen, check that screen before tapping on it: a tap finds the first visible match, which may still be on the old one.
 * A journey that fails because a change meant it to is updated in the same commit (`verify-app/SKILL.md`). The edge case's
 * journeys (`--demo edge`) are in `journeys-edge.mjs`, the finished student's (`--demo done`) in `journeys-done.mjs`, the
 * scenarios' (`--central`, `--mensa`, `--mail`) in `journeys-scenarios.mjs`, last in the suite.
 */
import { DONE_JOURNEYS } from "./journeys-done.mjs";
import { EDGE_JOURNEYS } from "./journeys-edge.mjs";
import { SCENARIO_JOURNEYS } from "./journeys-scenarios.mjs";

/** Links the page to the stand-in claude.ai through the sheet (every page load is a new install). */
import { todayJourneys } from "./journeys/today.mjs";
import { todayDataJourneys } from "./journeys/todayData.mjs";
import { onboardingTodayJourneys } from "./journeys/onboardingToday.mjs";
import { calendarJourneys } from "./journeys/calendar.mjs";
import { documentsLearningJourneys } from "./journeys/documentsLearning.mjs";
import { studyJourneys } from "./journeys/study.mjs";
import { flashcardJourneys } from "./journeys/flashcards.mjs";
import { learningDocsJourneys } from "./journeys/learningDocs.mjs";
import { campusJourneys } from "./journeys/campus.mjs";
import { planSetupJourneys } from "./journeys/planSetup.mjs";
import { mailSettingsJourneys } from "./journeys/mailSettings.mjs";
import { assistantGuideJourneys } from "./journeys/assistantGuide.mjs";
import { assistantLineJourneys } from "./journeys/assistantLines.mjs";
import { navigationJourneys } from "./journeys/navigation.mjs";
import { navigationCountJourneys } from "./journeys/navigationCounts.mjs";
import { postfachJourneys } from "./journeys/postfach.mjs";
import { postfachMailJourneys } from "./journeys/postfachMail.mjs";
import { postfachMoreJourneys } from "./journeys/postfachMore.mjs";
import { firstStartJourneys } from "./journeys/firstStart.mjs";
import { programmeSearchJourneys } from "./journeys/programmeSearch.mjs";

export const JOURNEYS = [
  ...todayJourneys,
  ...todayDataJourneys,
  ...onboardingTodayJourneys,
  ...calendarJourneys,
  ...documentsLearningJourneys,
  ...studyJourneys,
  ...postfachJourneys,
  ...postfachMoreJourneys,
  ...postfachMailJourneys,
  ...assistantLineJourneys,
  ...learningDocsJourneys,
  ...flashcardJourneys,
  ...campusJourneys,
  ...planSetupJourneys,
  ...mailSettingsJourneys,
  ...assistantGuideJourneys,
  ...navigationJourneys,
  ...navigationCountJourneys,
  ...firstStartJourneys,
  ...programmeSearchJourneys,
  ...EDGE_JOURNEYS,
  ...DONE_JOURNEYS,
  ...SCENARIO_JOURNEYS,
];

export const SMOKE_JOURNEYS = [
  "heute-core",
  "heute-ipad",
  "termine-day",
  "pruefungen",
  "termine-heute",
  "unterlagen-tree",
  "lernplan",
  "karten-session",
  "studium-overview",
  "postfach",
  "einstellungen",
  "kontakte",
  "mensa",
  "widgets-today",
  "ui-gallery",
  "nav",
  "einrichtung-demo-login",
];

/** Areas of the feature table without a journey, and why. */
export const UNCOVERED = {
  notifications:
    "system notifications, never delivered on web; the rows in Einstellungen are einstellungen's, the logic is unit-tested",
};
