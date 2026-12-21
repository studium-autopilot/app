/** The ILIAS pages of the demo: containers, "Meine Kurse und Gruppen", dashboard, calendar with its subscription modal, errors. */
import { ILIAS_ORIGIN } from "@studium-autopilot/uni";
import type { DemoDay } from "../dates";
import { block, esc, iliasPage, iliasSize, pageTable, pageText, permalinkUrl, row } from "./markup";
import type { CourseNode, FileNode, FolderNode, ObjectNode, SessionNode } from "./tree";

export const CALENDAR_TOKEN = "Demo0Kalender0Schluessel0000001x";
export const CALENDAR_CLIENT = "pr02";
export const calendarFeedUrl = (limited: 0 | 1) =>
  `${ILIAS_ORIGIN}/calendar.php?client_id=${CALENDAR_CLIENT}&token=${CALENDAR_TOKEN}&limited=${limited}`;

const COMMAND_CLASS: Readonly<Record<string, string>> = {
  crs: "ilObjCourseGUI",
  fold: "ilObjFolderGUI",
  grp: "ilObjGroupGUI",
};

export function commandClassOf(type: string): string {
  return COMMAND_CLASS[type] ?? "ilObjFolderGUI";
}

export function coursePage(course: CourseNode, day: DemoDay): string {
  const blocks = course.blocks.map((one, index) => {
    const prefix = one.itemGroup ? String(one.itemGroup) : one.rows;
    const parent = one.rows === "sess" ? course.ref : -1;
    return block(
      index + 1,
      one.title,
      one.items.map((node) => row(node, day, parent, prefix)).join("\n"),
      one.itemGroup,
    );
  });
  return iliasPage({
    title: course.title,
    center: `${pageText(course.intro)}${course.weekPlan ? pageTable(course.weekPlan.head, course.weekPlan.rows) : ""}\n${blocks.join("\n")}`,
    permalink: { type: "crs", ref: course.ref },
    tabs: { cmdClass: COMMAND_CLASS.crs ?? "", ref: course.ref },
  });
}

export function folderPage(folder: FolderNode, day: DemoDay): string {
  if (folder.type === "copa") return contentPage(folder);
  const rows = folder.children.map((node) => row(node, day, folder.ref, "_other")).join("\n");
  return iliasPage({
    title: folder.title,
    center: folder.children.length ? block(1, null, rows) : pageText("Dieser Ordner ist leer."),
    permalink: { type: folder.type, ref: folder.ref },
    tabs: { cmdClass: commandClassOf(folder.type), ref: folder.ref },
  });
}

/** File lists in content pages always show KB or MB ("12.3 KB"). */
const listSize = (bytes: number) => (bytes < 1000 ? `${(bytes / 1000).toFixed(2)} KB` : iliasSize(bytes));

/** A content page: page-editor text and a file list with `file_id` links (no tabs, as measured). */
function contentPage(page: FolderNode): string {
  const files = page.children.filter((node): node is FileNode => node.kind === "file");
  const items = files.map(
    (node) =>
      `<li class="ilc_flist_li_FileListItem"><a class="ilc_flist_a_FileListItemLink" ` +
      `href="${ILIAS_ORIGIN}/ilias.php?baseClass=ilrepositorygui&amp;cmdNode=yt:pq&amp;cmdClass=ilObjContentPageGUI&amp;cmd=downloadFile&amp;ref_id=${page.ref}&amp;file_id=il__file_${node.ref}" ` +
      `target="_blank">${esc(node.title)} (${listSize(node.file.bytes().length)})</a></li>`,
  );
  return iliasPage({
    title: page.title,
    center: `${pageText(page.text ?? "")}\n<div class="ilc_flist_FileList"><ul class="ilc_flist_FileList">\n${items.join("\n")}\n</ul></div>`,
    permalink: { type: "copa", ref: page.ref },
  });
}

/** Session info page: "Materialien zur Sitzung" as item boxes, then the date. */
export function sessionPage(session: SessionNode, day: DemoDay): string {
  const materials = session.children.map((node) => row(node, day, session.ref, null)).join("\n");
  const section = (
    index: number,
    heading: string,
    body: string,
  ) => `<div class="ilInfoScreenSec form-horizontal" id="infoscreen_section_${index}">
<div class="ilFormHeader clearfix"><h2 class="ilHeader">${heading}</h2></div>
<div class="form-group row"><div class="il_InfoScreenProperty control-label col-sm-4">&nbsp;</div><div class="il_InfoScreenPropertyValue col-sm-8">${body}</div></div>
</div>`;
  return iliasPage({
    title: session.title,
    center: `<form name="formInfoScreen" method="post" action="ilias.php?baseClass=ilrepositorygui&amp;cmdClass=ilInfoScreenGUI&amp;cmd=post&amp;ref_id=${session.ref}">
${session.children.length ? section(1, "Materialien zur Sitzung", materials) : ""}
${section(2, "Termin", esc(session.title))}
</form>`,
    permalink: { type: "sess", ref: session.ref },
  });
}

/** Exercises and forums: a logged-in page without items (the crawl never descends into them). */
export function objectPage(node: ObjectNode): string {
  return iliasPage({
    title: node.title,
    center: pageText(node.description ?? node.title),
    permalink: { type: node.type, ref: node.ref },
  });
}

export function membershipsPage(
  courses: readonly CourseNode[],
  groups: readonly FolderNode[],
  semesterTitle: string,
): string {
  const icon = (type: string, alt: string) =>
    `<img class="icon custom medium" src="./Customizing/skin/ovidius_ilias10.10/ovidius_ilias10/images/standard/icon_${type}.svg" alt="${alt}"/>`;
  const entry = (
    type: "crs" | "grp",
    ref: number,
    title: string,
    description: string,
  ) => `<li class="il-std-item-container"><div class="il-item il-std-item ">
<div class="media"><div class="media-left">${icon(type, type === "crs" ? "Kurs" : "Gruppe")}</div>
<div class="media-body"><h4 class="il-item-title"><a href="${permalinkUrl(type, ref)}">${esc(title)}</a></h4>
<div class="il-item-actions l-bar__space-keeper"><div class="l-bar__element"><div class="dropdown"><button class="btn btn-default dropdown-toggle" type="button" aria-haspopup="true" aria-expanded="false"><span class="caret"></span></button>
<ul class="dropdown-menu"><li><button class="btn btn-link" data-action="ilias.php?baseClass=ilrepositorygui&amp;cmd=leave&amp;ref_id=${ref}">${type === "crs" ? "Kursmitgliedschaft" : "Gruppenmitgliedschaft"} beenden</button></li></ul></div></div></div>
${description ? `<div class="il-item-description">${esc(description)}</div>` : ""}
</div></div></div></li>`;
  const items = [
    ...courses.map((course) => ({
      title: course.title,
      html: entry("crs", course.ref, course.title, course.description),
    })),
    ...groups.map((group) => ({
      title: group.title,
      html: entry("grp", group.ref, group.title, group.description ?? ""),
    })),
  ].sort((a, b) => (a.title < b.title ? -1 : a.title > b.title ? 1 : 0));
  return iliasPage({
    title: "Meine Kurse und Gruppen",
    center: `<div class="il-panel-listing-std-container"><h2>${esc(semesterTitle)}</h2>
<div class="il-item-group"><div class="il-item-group-items"><ul>
${items.map((item) => item.html).join("\n")}
</ul></div></div></div>`,
  });
}

export function dashboardPage(): string {
  return iliasPage({
    title: "Dashboard",
    center:
      '<div class="alert alert-info" role="status"><div class="ilAccHeadingHidden">Informationsmeldung</div>Sie haben aktuell noch keine Favoriten ausgewählt.</div>',
  });
}

export function calendarPage(day: DemoDay): string {
  const modal = `ilias.php?baseClass=ildashboardgui&cmdNode=x1:y2&cmdClass=ilcalendarsubscriptiongui&cmd=getModalForSubscription&category_id=0&seed=${day.today}&cmdMode=asynch`;
  return iliasPage({
    title: "Kalender",
    center: `<h1>Kalender</h1>
<div class="ilFloatRight"><span class="ilIcalIcon"><span id="il_ui_fw_2002_1"></span><button class="btn btn-default" id="il_ui_fw_2003_1">Abonnieren</button></span></div>
<script>
try { $(document).on('il_signal_2007_1', function(event, signalData) {
  let modal = document.getElementById('il_ui_fw_2002_1');
  il.UI.modal.showModal(modal, ${JSON.stringify({ ajaxRenderUrl: modal, keyboard: true, url: "#il_ui_fw_2002_1" }).replace(/\//g, "\\/")}, signalData, 'il_signal_2008_1');
}); } catch (e) { console.log(e); }
</script>`,
  });
}

export function subscriptionModal(): string {
  const link = (limited: 0 | 1, label: string, id: string) => `<div class="ilPermalinkContainer input-group">
<label for="${id}"><a href="${esc(calendarFeedUrl(limited))}" class="permalink_label">${label}</a></label>
<input size="30" class="form-control" id="${id}" type="text" value="${esc(calendarFeedUrl(limited))}" readonly="readonly" />
</div>`;
  return `<dialog class="c-modal il-modal-roundtrip" tabindex="-1"><div class="modal-dialog" role="document"><div class="modal-content">
<div class="modal-header"><h1 class="modal-title">Kalender abonnieren</h1></div>
<div class="modal-body">Verwenden Sie eine der folgenden Adressen, um mittels anderer Anwendungen auf Ihren Kalender zuzugreifen.<br />
${link(0, "iCal-URL", "current_perma_link")}<br />
${link(1, "iCal-URL (Google Kalender)", "current_perma_link_limited")}
</div></div></div></dialog>`;
}

/** Where ILIAS sends objects the student may not see, or that don't exist. */
export function noAccessPage(): string {
  return iliasPage({
    title: "Magazin",
    center:
      '<div class="alert alert-danger" role="alert"><div class="ilAccHeadingHidden">Fehlermeldung</div>Sie haben keine Berechtigung, auf das Objekt zuzugreifen.</div>',
    permalink: { type: "root", ref: 1 },
  });
}

export function iliasLoginPage(): string {
  return `<!DOCTYPE html>
<html lang="de" dir="ltr"><head><meta charset="utf-8" /><title>Anmelden - ILIAS</title></head>
<body><div class="il-layout-page">
<header><ul class="il-maincontrols-metabar" role="menubar" aria-label="Metaleiste">
<li role="none"><a class="il-link link-bulky" href="${ILIAS_ORIGIN}/login.php?cmd=force_login&amp;lang=de"><span class="bulky-label">Deutsch</span></a></li>
</ul></header>
<main class="il-layout-page-content"><div id="il_center_col" class="col-sm-12">
<div class="alert alert-danger" role="alert"><div class="ilAccHeadingHidden">Fehlermeldung</div>Die von Ihnen gewählte Seite steht nur angemeldeten Benutzern zur Verfügung.</div>
<form name="formlogin" method="post" action="${ILIAS_ORIGIN}/shib_login.php"><input type="hidden" name="sendLogin" value="1" />
<a href="shib_login.php?target=" id="shib_login_link">&gt;&gt; Login mit zentraler Universitäts-Kennung &lt;&lt;</a></form>
</div></main></div></body></html>`;
}
