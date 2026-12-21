/**
 * The demo student's exam registrations on Alma's page "Belegungen", from the day the Haupttermin's window of the central
 * snapshot's semester opens: E230 (Makro II), whose date the central data still has to follow, so Prüfungen's checklist ticks it
 * "laut Alma" while B180 stays to register. The worst case adds an exam of no module of the student's, with the longest title,
 * which Prüfungen lists under "Weitere Belegungen in Alma".
 */
import type { DemoDay } from "../dates";
import type { DemoRegistration } from "./pages";

const SEMESTER = "WS 2026/27";
const WINDOW_OPENS = "2026-12-07";

const NORMAL: readonly DemoRegistration[] = [
  { title: "E230-1 Macroeconomics II", date: "2027-02-10", status: "zugelassen" },
];

const WORST_EXTRA: DemoRegistration = {
  title:
    "X901-2 Seminar zu ausgewählten Fragen der empirischen Wirtschaftsforschung und der Finanzwissenschaft (Blockveranstaltung)",
  date: "2027-03-02",
  status: "angemeldet",
};

export function demoRegistrations(worst = false): (day: DemoDay) => readonly DemoRegistration[] {
  return (day) =>
    day.semester === SEMESTER && day.today >= WINDOW_OPENS ? (worst ? [...NORMAL, WORST_EXTRA] : NORMAL) : [];
}
