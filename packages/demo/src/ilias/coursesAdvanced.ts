/**
 * The third-semester courses of the demo student (Economics track: E210, E230, S220, plus B290 as Elective Studies) and the
 * advisory course without a module code. English titles where the module is taught in English, as on Ovidius.
 */
import type { DemoDay } from "../dates";
import { archive, exerciseSheet, sheet, slides } from "../documents/files";
import { weeklySessions } from "./sessions";
import type { CourseNode, FileNode } from "./tree";

const E210 = "E210 Microeconomics II";
const E230 = "E230 Macroeconomics II";
const S220 = "S220 Quantitative Methods";
const B290 = "B290 Global Strategy";

function file(ref: number, title: string, demo: FileNode["file"], days: number, minute: number): FileNode {
  return { kind: "file", ref, title, file: demo, modified: { days, minute } };
}

export function e210Course(semester: string): CourseNode {
  return {
    kind: "course", ref: 5310300, title: `E210 Microeconomics II - ${semester}`, moduleCode: "E210",
    description: "Lecture Tue 2–4 pm, exercise Fri 10 am–12 pm", intro: "Slides and problem sets are uploaded before each lecture.",
    blocks: [{
      title: "Inhalt", rows: "_other",
      items: [
        { kind: "folder", type: "fold", ref: 5310310, title: "Lecture Slides", children: [
          file(5310311, "Slides Chapter 1 – Choice under Uncertainty", slides(E210, [
            { heading: "Chapter 1: Choice under Uncertainty", lines: [] },
            { heading: "Expected utility", lines: ["Lotteries over outcomes", "Risk aversion: u concave", "Certainty equivalent below the expected value"] },
          ]), -26, 790),
          file(5310312, "Slides Chapter 2 – General Equilibrium", slides(E210, [
            { heading: "Chapter 2: General Equilibrium", lines: [] },
            { heading: "Edgeworth box", lines: ["Two consumers, two goods", "Pareto efficiency: MRS of both consumers equal"] },
            { heading: "Welfare theorems", lines: ["First: every competitive equilibrium is Pareto efficient"] },
          ]), -12, 790),
          file(5310313, "Slides Chapter 3 – Market Power", slides(E210, [
            { heading: "Chapter 3: Market Power", lines: [] },
            { heading: "Monopoly", lines: ["Marginal revenue equals marginal cost", "Deadweight loss compared to perfect competition"] },
          ]), 0, 470),
        ] },
        { kind: "folder", type: "fold", ref: 5310320, title: "Problem Sets", children: [
          file(5310321, "Problem Set 1", exerciseSheet(E210, "Problem Set 1", [["Compute the certainty equivalent of a 50:50 lottery over 0 and 100 for u(x) = x^0.5."]]), -24, 600),
          file(5310322, "Problem Set 2", exerciseSheet(E210, "Problem Set 2", [["Find the contract curve for u = x·y and v = x + y."], ["Is the allocation (5, 5) Pareto efficient?"]]), -10, 600),
        ] },
        file(5310330, "Syllabus", sheet(E210, [{ heading: "Syllabus Microeconomics II", lines: ["Exam: written, 90 minutes", "Problem sets are not graded"] }]), -36, 540),
      ],
    }],
  };
}

export function e230Course(semester: string): CourseNode {
  return {
    kind: "course", ref: 5310400, title: `E230 Macroeconomics II - ${semester}`, moduleCode: "E230",
    description: "Lecture Wed 10 am–12 pm", intro: "Please read the organisational notes first.",
    blocks: [{
      title: "Inhalt", rows: "_other",
      items: [
        { kind: "folder", type: "copa", ref: 5310410, title: "Organisatorisches", text: "Room changes are announced here and in Alma.", children: [
          file(5310411, "Course Outline.pdf", sheet(E230, [{ heading: "Course Outline", lines: ["1 Growth facts", "2 Solow model", "3 Endogenous growth", "4 Business cycles"] }]), -37, 520),
          file(5310412, "Reading List.pdf", sheet(E230, [{ heading: "Reading List", lines: ["Textbook chapters 1–6", "Two articles per topic, see the outline"] }]), -37, 525),
        ] },
        { kind: "folder", type: "fold", ref: 5310420, title: "Slides", children: [
          file(5310421, "Lecture 1 – Growth Facts", slides(E230, [{ heading: "Lecture 1: Growth Facts", lines: [] }, { heading: "Kaldor facts", lines: ["Output per worker grows at a roughly constant rate", "Capital-output ratio roughly constant"] }]), -28, 560),
          file(5310422, "Lecture 2 – The Solow Model", slides(E230, [{ heading: "Lecture 2: The Solow Model", lines: [] }, { heading: "Steady state", lines: ["s · f(k*) = (n + d) · k*, d: depreciation", "Golden rule: f'(k) = n + d"] }]), -14, 560),
        ] },
        { kind: "object", type: "frm", ref: 5310430, title: "Discussion Forum" },
      ],
    }],
  };
}

export function s220Course(semester: string): CourseNode {
  return {
    kind: "course", ref: 5310500, title: `S220 Quantitative Methods in Economics and Business Administration - ${semester}`,
    moduleCode: "S220", description: "Lecture Thu 8–10 am, R exercise Fri 2–4 pm", intro: "R and RStudio are installed in the PC pool.",
    blocks: [{
      title: "Inhalt", rows: "_other",
      items: [
        { kind: "folder", type: "fold", ref: 5310510, title: "Slides", children: [
          file(5310511, "Slides Week 1 – Linear Regression", slides(S220, [{ heading: "Week 1: Linear Regression", lines: [] }, { heading: "OLS", lines: ["Minimise the sum of squared residuals", "b = (X'X)^(–1) X'y"] }]), -25, 450),
          file(5310512, "Slides Week 2 – Inference", slides(S220, [{ heading: "Week 2: Inference", lines: [] }, { heading: "t test", lines: ["t = b / se(b)", "Reject H0 at 5 % if |t| > 1.96"] }]), -11, 450),
        ] },
        { kind: "folder", type: "fold", ref: 5310520, title: "R-Übungen", children: [
          file(5310521, "Daten & Code (R)", archive([
            { name: "lohn.csv", text: "id,lohn,bildung,erfahrung\n1,18.5,12,3\n2,24.0,16,5\n3,15.2,10,8\n" },
            { name: "uebung2.R", text: "daten <- read.csv(\"lohn.csv\")\nmodell <- lm(lohn ~ bildung + erfahrung, data = daten)\nsummary(modell)\n" },
          ]), -3, 900),
          file(5310522, "R-Übung 2 – Hinweise", sheet(S220, [{ heading: "R-Übung 2", lines: ["Entpacken Sie das Archiv in einen Ordner", "Öffnen Sie uebung2.R in RStudio"] }]), -3, 905),
        ] },
        { kind: "object", type: "exc", ref: 5310530, title: "Problem Set 3", description: "Upload your R script and a PDF", due: { days: 12, minute: 1440 } },
      ],
    }],
  };
}

export function b290Course(day: DemoDay, semester: string): CourseNode {
  const sessions = weeklySessions(day, {
    course: 6, weekday: 1, startMinute: 855, endMinute: 945, label: "Session", header: B290,
    topics: ["Kick-off", "Industry Analysis", "Competitive Advantage", "Going International", "Case: Market Entry", "Global Value Chains", "Case Presentations"],
    outline: (topic) => [{ heading: "Agenda", lines: [`${topic}: concepts`, "Discussion in groups", "Preparation for next week"] }],
  });
  return {
    kind: "course", ref: 5310600, title: `B290 Global Strategy - ${semester}`, moduleCode: "B290",
    description: "Seminar Mon 2–4 pm", intro: "Case groups of four; sign up in the first session.",
    blocks: [
      { title: "Sitzungen", rows: "sess", items: sessions },
      {
        title: "Inhalt", rows: "_other",
        items: [
          file(5310610, "Kick-off – Global Strategy", slides(B290, [{ heading: "Global Strategy – Kick-off", lines: ["Course format", "Case groups", "Grading"] }]), -30, 820),
          file(5310611, "Case Study Guidelines", sheet(B290, [
            { heading: "Case Study Guidelines", lines: ["Groups of four", "Presentation: 20 minutes plus discussion"] },
            { heading: "Grading", lines: ["Presentation 40 %", "Written case report 60 %"] },
          ]), -30, 825),
        ],
      },
    ],
  };
}

export function advisoryCourse(): CourseNode {
  const header = "Studienfachberatung Wirtschaftswissenschaft";
  return {
    kind: "course", ref: 5310700, title: "Studienfachberatung Wirtschaftswissenschaft", moduleCode: null,
    description: "Informationen für alle Bachelorstudiengänge", intro: "Sprechstunden finden Sie auf der Website der Fakultät.",
    blocks: [{
      title: "Inhalt", rows: "_other",
      items: [
        file(5310710, "Leitfaden Prüfungsanmeldung", sheet(header, [
          { heading: "Prüfungsanmeldung in Alma", lines: ["Anmeldung im Anmeldezeitraum über Alma", "Abmeldung bis eine Woche vor der Prüfung"] },
          { heading: "Häufige Fragen", lines: ["Zweitversuch: erneute Anmeldung nötig", "Nachholtermin: eigene Anmeldung"] },
        ]), -45, 600),
        file(5310711, "Studienverlaufsplan Economics", sheet(header, [{ heading: "Studienverlaufsplan Economics", lines: ["1. Semester: B110, B180, E101, S100, S110", "3. Semester: E210, E230, S220, Schwerpunkt"] }]), -45, 605),
      ],
    }],
  };
}
