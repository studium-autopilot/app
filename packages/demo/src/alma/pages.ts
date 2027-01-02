/**
 * Alma (HISinOne) pages after `packages/uni/fixtures/alma`: the start page with #mobileLoginForm, the logged-in start page
 * (logout link plus the hidden #sessionTimeoutLoginForm), the rejection, the timetable page with the hidden iCal dialog and the
 * page "Belegungen" with the student's exam registrations, or nothing registered. "Studienservice" has the degrees but no personal
 * data: the demo student has none.
 */
import {
  parseSemesterName,
  weekday,
  type IsoDate,
  type RecordedDegree,
  type SemesterName,
} from "@studium-autopilot/core";
import { ALMA_ORIGIN, ALMA_PATHS } from "@studium-autopilot/uni";
import { esc } from "../ilias/markup";

export const ALMA_FEED_USER = "00000000-0000-4000-8000-0000000de770";
export const ALMA_FEED_HASH = "de770de770de770de770de770de770de";
export const almaFeedUrl = () =>
  `https://alma.uni-tuebingen.de:443${ALMA_PATHS.timetableFeed}?user=${ALMA_FEED_USER}&hash=${ALMA_FEED_HASH}&termgroup=`;

const LOGIN_ACTION = "https://alma.uni-tuebingen.de:443/alma/rds?state=user&amp;type=1&amp;category=auth.login";

const page = (title: string, body: string) => `<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" lang="de">
<head><meta charset="utf-8"><title>${title}</title></head>
<body>
${body}
</body>
</html>`;

const loginForm = `<form id="mobileLoginForm" name="mobileLoginForm" class="noDisplay formular full-screen-waiting-behavior" method="post" action="${LOGIN_ACTION}">
  <input type="hidden" name="userInfo" value="">
  <input type="hidden" id="ajaxTokenMobile" name="ajax-token" value="de770000-1111-4222-8333-444444444444">
  <label for="loginName">Benutzerkennung</label><input class="input_login_hisinone" id="loginName" name="asdf" type="text">
  <label for="loginPassword">Passwort</label><input class="input_login_hisinone" id="loginPassword" name="fdsa" type="password">
</form>
<form id="loginForm" name="loginform" class="formular full-screen-waiting-behavior " method="post" action="${LOGIN_ACTION}"></form>`;

const loggedInHeader = `<div id="header">
  <a class="topMenuLink mainnavLink link_simple" href="/alma/rds?state=user&amp;type=3&amp;category=auth.logout" id="widgetRender:1:burgerNavi:logoutLink">Abmelden</a>
</div>
<form id="sessionTimeoutLoginForm" name="loginform" class="formular full-screen-waiting-behavior" method="post" action="${LOGIN_ACTION}&amp;re=last">
  <p>Ihre Sitzung ist aus Sicherheitsgründen abgelaufen. Bitte melden Sie sich erneut an.</p>
  <input id="asdf" name="asdf" type="text"><input id="fdsa" name="fdsa" type="password">
</form>`;

export function almaStartPage(): string {
  return page(
    "Startseite – Alma",
    `${loginForm}
<form id="startPage" name="startPage" method="post" action="${ALMA_PATHS.start}"><h1>Willkommen in Alma</h1><input type="hidden" name="startPage_SUBMIT" value="1"></form>`,
  );
}

export function almaRejectedPage(): string {
  return page(
    "Startseite – Alma",
    `${loginForm}
<form id="startPage" name="startPage" method="post" action="${ALMA_PATHS.start}">
<div id="startPage:messages-infobox:error" data-infobox-type="Error" class="infobox error_infobox messages-infobox">
<h2 class="messages_infobox_header">Fehler: </h2>
<ul class="listMessages"><li class="">Ihre Anmeldung war leider nicht erfolgreich. Bitte überprüfen Sie Benutzerkennung und Passwort.</li></ul>
</div>
<input type="hidden" name="startPage_SUBMIT" value="1"></form>`,
  );
}

export function almaHomePage(): string {
  return page(
    "Alma",
    `${loggedInHeader}
<form id="startPage" name="startPage" method="post" action="${ALMA_PATHS.start}"><h1>Startseite</h1><input type="hidden" name="startPage_SUBMIT" value="1"></form>`,
  );
}

export function almaTimetablePage(): string {
  const link = esc(almaFeedUrl());
  return page(
    "Stundenplan",
    `${loggedInHeader}
<form id="plan" name="plan" method="post" action="/alma/pages/plan/individualTimetable.xhtml">
  <h1>Stundenplan</h1>
  <div id="plan:scheduleConfiguration:anzeigeoptionen:ical" class="displayInline popupDismissable">
  <button id="plan:scheduleConfiguration:anzeigeoptionen:ical:showPopup" type="button" class="submit_calendar_go"><span>Daten für iCalendar (ics) exportieren</span></button>
  <div class="popoverContainer" style="display:none;" role="dialog"><div class="permalink-popup-content">
  <div class="permalink-description">Benutzen Sie diesen Link um die Daten in Ihren Kalender zu importieren.</div>
  <div class="permalink-url"><textarea id="plan:scheduleConfiguration:anzeigeoptionen:ical:cal_add" name="plan:scheduleConfiguration:anzeigeoptionen:ical:cal_add" class="input_readonly textarea_standard" readonly="readonly" data-page-permalink="${link}">${link}</textarea></div>
  <div class="permalink-actions"><button id="plan:scheduleConfiguration:anzeigeoptionen:ical:renewSecurityToken" name="plan:scheduleConfiguration:anzeigeoptionen:ical:renewSecurityToken" type="submit" class="submit_linkLook immediate"><span>Sicherheitsmaßnahmen erneuern</span></button></div>
  </div></div></div>
  <input type="hidden" name="plan_SUBMIT" value="1">
</form>`,
  );
}

/** An exam registration on the page "Belegungen", as Alma's unit says it. */
export interface DemoRegistration {
  /** Alma's caption after "Prüfung:" ("E230-1 Macroeconomics II"). */
  title: string;
  date: IsoDate;
  status: string;
}

/**
 * `semester`: the one the page shows, as the app names it ("WS 2026/27"). The registrations as Alma lists them, one unit each, in
 * the markup of the measured page (`packages/uni/fixtures/alma/enrollments-exam.html`); none, the measured empty page.
 */
export function almaEnrollmentsPage(semester: SemesterName, registrations: readonly DemoRegistration[] = []): string {
  const name = semester.replace(/^WS /, "Wintersemester ").replace(/^SS /, "Sommersemester ");
  const div = "studentOverviewForm:enrollmentsDiv";
  const result = `${div}:termEnrollmentDiv:termResult`;
  const nothing = registrations.length
    ? "Sie haben bisher keine Veranstaltungen belegt."
    : "Sie haben bisher keine Veranstaltungen belegt und keine Prüfungen angemeldet.";
  const units = registrations.map((r, i) => enrollmentUnit(result, i, r, semester)).join("\n");
  return page(
    "Belegungen – Alma",
    `${loggedInHeader}
<form id="studentOverviewForm" name="studentOverviewForm" method="post" action="/alma/pages/cm/exa/enrollment/info/start.xhtml">
<div id="${div}">
  <div id="${div}:termSelector"><h2>Semesterauswahl</h2>
  <select id="${div}:termSelector:termPeriodDropDownList_input" name="${div}:termSelector:termPeriodDropDownList_input" aria-label="Semester"><option value="de770" selected="selected">${name}</option></select></div>
  <div id="${div}:termEnrollmentDiv"><h2>Ihre Belegungen und Zulassungen</h2>
  <div id="${result}"><div class="helptext"><div class="fieldsetMessageText infoBox">${nothing}</div></div>
${units}</div></div>
</div>
</form>`,
  );
}

/** "2027-02-10" → "Mittwoch 10.02.27", as Alma writes an exam's day. */
function almaDay(date: IsoDate): string {
  const [year = "", month = "", day = ""] = date.split("-");
  const name = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"][weekday(date) - 1];
  return `${name} ${day}.${month}.${year.slice(2)}`;
}

function enrollmentUnit(result: string, index: number, r: DemoRegistration, semester: SemesterName): string {
  const unit = `${result}:unit-Belegung${index}`;
  const id = parseSemesterName(semester);
  const term = id ? `${id.term === "winter" ? "WiSe" : "SoSe"} ${id.year}` : semester;
  return `<div id="${unit}" class="datatable"><div id="${unit}:tableGroup" class="dataTableTableGroup noneCol"><div class="floatLeft">
<h2 class="table_caption">Prüfung: ${esc(r.title)}</h2></div>
<table class="tableOverflowFix" role="presentation"><tr><td><div class="overflowAuto">
<table id="${unit}:unit-Belegung${index}Table" class="belegungen table"><thead><tr><th><span>Termine und Räume</span></th><th><span>Status</span></th><th><span>Aktionen</span></th></tr></thead>
<tbody id="${unit}:unit-Belegung${index}Table:tbody_element"><tr class="listRowOdd"><td class="singleLine column0"><div class="whiteSpaceNormal">1. Parallelgruppe Klausur
<ul class="listStyleIconSimple"><li> ${almaDay(r.date)}  Keine Uhrzeit festgelegt<div>Prüfungsform: Klausur</div></li></ul></div></td>
<td class="singleLine column1"><div><ul class="listNoStyle"><li><div class="whiteSpaceNormal">
Ihr aktueller Status:
<span class="textBold">${esc(r.status)}</span>
<br/><div>Semester der Leistung:  <span class="textBold">${term}</span></div>
</div></li></ul></div></td>
<td class=" column2"><div><button type="submit" value="Ab-/Ummelden" class="submit_door_out_arrow_red"><span>Ab-/Ummelden</span></button></div></td></tr></tbody></table></div>
</td></tr></table></div></div>`;
}

/** The name of the button that opens "Meine Studiengänge". */
export const STUDY_TAB = "studyserviceForm:content.2";

/** "Studienservice": `degrees` with their tab open, null for the tab the page opens on. */
export function almaStudyServicePage(degrees: readonly RecordedDegree[] | null): string {
  const form = "studyserviceForm";
  const shown = degrees
    ? degrees.map((degree, i) => degreeBlock(`${form}:stgStudent:${i}`, degree)).join("\n")
    : "<h2>Einzureichende Unterlagen</h2><p>Es liegen keine einzureichenden Unterlagen vor.</p>";
  return page(
    "Studienservice",
    `${loggedInHeader}
<form id="${form}" name="${form}" method="post" action="${ALMA_PATHS.studyService.split("?")[0]}?_flowExecutionKey=${degrees ? "e1s2" : "e1s1"}">
<h1>Studienservice</h1>
<button type="submit" id="${form}:documents_TabBtn" name="${form}:content.1"><span>Einzureichende Unterlagen</span></button>
<button type="submit" id="${form}:stgStudent_TabBtn" name="${STUDY_TAB}"><span>Meine Studiengänge</span></button>
${shown}
<input type="hidden" name="${form}_SUBMIT" value="1">
</form>`,
  );
}

function degreeBlock(id: string, degree: RecordedDegree): string {
  const cell = (row: number, name: string, text: string) =>
    `<td><span id="${id}:table:${row}:${name}Outputtext">${esc(text)}</span></td>`;
  const rows = degree.subjects.map(
    (one, row) =>
      `<tr>${cell(row, "subject", one.name)}${cell(row, "subjectIndicator", one.mark)}` +
      cell(row, "examinationVersion", one.poYear === null ? "" : `Prüfungsordnungsversion ${one.poYear}`) +
      `${cell(row, "studysemester", one.semester === null ? "" : `${one.semester},0`)}</tr>`,
  );
  return `<div id="${id}:fieldsetDegreeProgram_1"><h2>${esc(degree.heading)}</h2><table>
<thead><tr><th>Fach</th><th>Fachkennzeichen</th><th>Prüfungsordnungsversion</th><th>Fachsemester</th></tr></thead>
<tbody>${rows.join("\n")}</tbody></table></div>`;
}

export const ALMA_START = ALMA_ORIGIN + ALMA_PATHS.start;
