// What the App Store images say (scripts/store-shots.mjs): headlines and the content of our own cards, the same on iPhone and
// iPad so both listings tell one story. Where each piece sits is the device's business (store-shots.mjs, store-ipad.mjs).
import { svg } from "./store-frame.mjs";

/** Three lines each (ink / grey / ink); `{glyph}` swaps a letter for the image's coloured tile. */
export const HEADLINES = {
  "01-ein-login": [["ILIAS, Alma,", "Postfach und mehr.", "Ein L{key}gin."], "cobalt"],
  "02-ki": [["Dein KI-Assistent", "kennt jede F{doc}lie", "und jede Note."], "purple"],
  "03-gruppen": [["Fachschaft,", "Initiativen, Uni:", "alles an einem {pin}rt."], "orange"],
  "04-unterlagen": [["Neue Folien?", "Schon geladen,", "schon s{folder}rtiert."], "green"],
  "05-fristen": [["Jede Frist,", "jede Prüfung,", "rechtzeitig v{bell}rher."], "red"],
  "06-studium": [["Jedes Modul,", "jede N{cap}te,", "bis zum Abschluss."], "blue"],
};

export const LOGIN_LABEL = "Alles, was dein Uni-Login öffnet";
export const LOGIN_ITEMS = [
  ["doc", "ILIAS"],
  ["cal", "Alma"],
  ["mail", "Postfach"],
  ["fork", "Mensa"],
  ["cards", "Lernen"],
];

/** A short exchange with the student's own assistant; `who` adds the card's caption. */
export const chat = ({ who = true } = {}) => `<div class="chat">${who ? `<div class="who">Dein KI-Assistent</div>` : ""}
  <div class="q">Was kommt in der Klausur Makro II zu IS-LM dran?</div>
  <div class="a">Laut <b>Folien Kapitel 4</b> vor allem die Verschiebung der IS-Kurve bei Fiskalpolitik und das Gleichgewicht im kurzen Lauf.<br>
  <span class="cite"><i></i>E230 Makro II · Folien Kapitel 4 · S. 14</span></div>
  <div class="q">Und welchen Schnitt habe ich gerade?</div>
  <div class="a">Deine Gesamtnote steht bei <b>2,16</b>, mit 51 von 180 ECTS.</div></div>`;

const event = (day, date, title, mark, source) =>
  `<div class="row"><div class="when">${day}<b>${date}</b></div><div class="what"><div class="t">${title}</div><div class="src">${svg(mark, 34)}${source}</div></div></div>`;

// The groups' sources as the live data reads them (quellen.json): the Fachschaft's and InOne Consult's Instagram and website,
// the university's Rundmail.
export const groupWeek = () => `<div class="app"><div class="cap">Diese Woche</div>
  ${event("Do", "17.", "Spieleabend der Fachschaft", "insta", "Freie Fachschaft · Instagram")}
  ${event("Fr", "18.", "Bewerbungsschluss InOne Consult", "globe", "InOne Consult · Website")}
  ${event("Mo", "21.", "Weihnachtskonzert des Collegium musicum", "envelope", "Universität Tübingen · Rundmail")}</div>`;

// The same slides in the Files app, where the app keeps them (docs/documents.md): a folder per module named `<Code> <catalog
// title>`, then ILIAS's own folders, files named `<Code> <ILIAS title>`. Titles as the demo's B180 course has them, dates as
// the iPad shot of 22.12.2026 shows them (the demo's dates move with the day).
const file = (name, date) =>
  `<div class="file">${svg("pdf", 64)}<div class="fn"><div class="t">${name}</div><div class="d">${date}</div></div></div>`;
export const filesApp = () => `<div class="files"><div class="path">Studium Autopilot › B180 Jahresabschluss</div>
  <div class="dir">Vorlesungsfolien</div>
  ${file("B180 Folien Kapitel I – Gegenstand und Zweck des Rechnungswesens.pdf", "23.11.2026")}
  ${file("B180 Folien Kapitel II – Finanzbuchhaltung.pdf", "07.12.2026")}
  ${file("B180 Folien Kapitel III – Der Jahresabschluss.pdf", "21.12.2026")}</div>`;

const note = (title, body, time) =>
  `<div class="note"><div class="ic">${svg("cap", 64)}</div><div class="tx"><b>${title}</b><br>${body}</div><div class="tm">${time}</div></div>`;

// The notifications say what the app's own say (apps/mobile/src/services/notificationText.ts): kind and module code, never a
// course or assignment title.
export const notes = () => [
  note("Frist morgen", "Abgabe 4 in S100 morgen, 12:00", "jetzt"),
  note("Anmeldung endet in einer Woche", "Prüfung in B180: bis Mo 18.01.", "9:00"),
];
