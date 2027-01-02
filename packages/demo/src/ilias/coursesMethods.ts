/**
 * The third-semester courses of the demo student (Economics track: E210, E230, S220, plus B290 as Elective Studies) and the
 * advisory course without a module code. English titles where the module is taught in English, as on Ovidius.
 */
import type { DemoDay } from "../dates";
import { archive, sheet, slides } from "../documents/files";
import { weeklySessions } from "./sessions";
import type { CourseNode, FileNode, FolderNode } from "./tree";

const S220 = "S220 Quantitative Methods";
const B290 = "B290 Global Strategy";

function file(ref: number, title: string, demo: FileNode["file"], days: number, minute: number): FileNode {
  return { kind: "file", ref, title, file: demo, modified: { days, minute } };
}

export function s220Course(semester: string): CourseNode {
  return {
    kind: "course",
    ref: 5310500,
    title: `S220 Quantitative Methods in Economics and Business Administration - ${semester}`,
    moduleCode: "S220",
    description: "Lecture Thu 8–10 am, R exercise Fri 2–4 pm",
    intro: "R and RStudio are installed in the PC pool.",
    blocks: [
      {
        title: "Inhalt",
        rows: "_other",
        items: [
          {
            kind: "folder",
            type: "fold",
            ref: 5310510,
            title: "Slides",
            children: [
              file(
                5310511,
                "Slides Week 1 – Linear Regression",
                slides(S220, [
                  { heading: "Week 1: Linear Regression", lines: [] },
                  { heading: "OLS", lines: ["Minimise the sum of squared residuals", "b = (X'X)^(–1) X'y"] },
                ]),
                -25,
                450,
              ),
              file(
                5310512,
                "Slides Week 2 – Inference",
                slides(S220, [
                  { heading: "Week 2: Inference", lines: [] },
                  { heading: "t test", lines: ["t = b / se(b)", "Reject H0 at 5 % if |t| > 1.96"] },
                ]),
                -11,
                450,
              ),
            ],
          },
          {
            kind: "folder",
            type: "fold",
            ref: 5310520,
            title: "R-Übungen",
            children: [
              file(
                5310521,
                "Daten & Code (R)",
                archive([
                  { name: "lohn.csv", text: "id,lohn,bildung,erfahrung\n1,18.5,12,3\n2,24.0,16,5\n3,15.2,10,8\n" },
                  {
                    name: "uebung2.R",
                    text: 'daten <- read.csv("lohn.csv")\nmodell <- lm(lohn ~ bildung + erfahrung, data = daten)\nsummary(modell)\n',
                  },
                ]),
                -3,
                900,
              ),
              file(
                5310522,
                "R-Übung 2 – Hinweise",
                sheet(S220, [
                  {
                    heading: "R-Übung 2",
                    lines: ["Entpacken Sie das Archiv in einen Ordner", "Öffnen Sie uebung2.R in RStudio"],
                  },
                ]),
                -3,
                905,
              ),
            ],
          },
          {
            kind: "object",
            type: "exc",
            ref: 5310530,
            title: "Problem Set 3",
            description: "Upload your R script and a PDF",
            due: { days: 12, minute: 1440 },
          },
        ],
      },
    ],
  };
}

export function b290Course(day: DemoDay, semester: string): CourseNode {
  const sessions = weeklySessions(day, {
    course: 6,
    weekday: 1,
    startMinute: 855,
    endMinute: 945,
    label: "Session",
    header: B290,
    topics: [
      "Kick-off",
      "Industry Analysis",
      "Competitive Advantage",
      "Going International",
      "Case: Market Entry",
      "Global Value Chains",
      "Case Presentations",
    ],
    outline: (topic) => [
      { heading: "Agenda", lines: [`${topic}: concepts`, "Discussion in groups", "Preparation for next week"] },
    ],
  });
  return {
    kind: "course",
    ref: 5310600,
    title: `B290 Global Strategy - ${semester}`,
    moduleCode: "B290",
    description: "Seminar Mon 2–4 pm",
    intro: "Case groups of four; sign up in the first session.",
    blocks: [
      { title: "Sitzungen", rows: "sess", items: sessions },
      {
        title: "Inhalt",
        rows: "_other",
        items: [
          file(
            5310610,
            "Kick-off – Global Strategy",
            slides(B290, [
              { heading: "Global Strategy – Kick-off", lines: ["Course format", "Case groups", "Grading"] },
            ]),
            -30,
            820,
          ),
          file(
            5310611,
            "Case Study Guidelines",
            sheet(B290, [
              {
                heading: "Case Study Guidelines",
                lines: ["Groups of four", "Presentation: 20 minutes plus discussion"],
              },
              { heading: "Grading", lines: ["Presentation 40 %", "Written case report 60 %"] },
            ]),
            -30,
            825,
          ),
        ],
      },
      { title: "Gruppen", rows: "_other", items: [b290Tutorial()] },
    ],
  };
}

/** A course held in English names its groups in English. */
export function b290Tutorial(): FolderNode {
  return {
    kind: "folder",
    type: "grp",
    ref: 5310650,
    title: "Tutorial 3: Thursday 4 pm - 6 pm",
    member: true,
    children: [],
  };
}

export function advisoryCourse(): CourseNode {
  const header = "Studienfachberatung Wirtschaftswissenschaft";
  return {
    kind: "course",
    ref: 5310700,
    title: "Studienfachberatung Wirtschaftswissenschaft",
    moduleCode: null,
    description: "Informationen für alle Bachelorstudiengänge",
    intro: "Sprechstunden finden Sie auf der Website der Fakultät.",
    blocks: [
      {
        title: "Inhalt",
        rows: "_other",
        items: [
          file(
            5310710,
            "Leitfaden Prüfungsanmeldung",
            sheet(header, [
              {
                heading: "Prüfungsanmeldung in Alma",
                lines: ["Anmeldung im Anmeldezeitraum über Alma", "Abmeldung bis eine Woche vor der Prüfung"],
              },
              {
                heading: "Häufige Fragen",
                lines: ["Zweitversuch: erneute Anmeldung nötig", "Nachholtermin: eigene Anmeldung"],
              },
            ]),
            -45,
            600,
          ),
          file(
            5310711,
            "Studienverlaufsplan Economics",
            sheet(header, [
              {
                heading: "Studienverlaufsplan Economics",
                lines: ["1. Semester: B110, B180, E101, S100, S110", "3. Semester: E210, E230, S220, Schwerpunkt"],
              },
            ]),
            -45,
            605,
          ),
        ],
      },
    ],
  };
}
