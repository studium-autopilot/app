/**
 * ILIAS 10 (Ovidius) markup for the demo pages, after the measured fixtures in `packages/uni/fixtures/ilias-pages`: page shell
 * with metabar and footer permalink, container blocks and list rows. Only structure the readers rely on, nothing more.
 */
import { addDays } from "@studium-autopilot/core";
import { ILIAS_ORIGIN } from "@studium-autopilot/uni";
import { iliasDateTime, type DemoDay } from "../dates";
import type { FileNode, FolderNode, ObjectNode, PageCell, TreeNode } from "./tree";

const SKIN = "./Customizing/skin/ovidius_ilias10.10/ovidius_ilias10/images/standard";
export const LOGOUT_TOKEN = "0demo0rtoken0000000000000000000";

export function esc(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export const fileUrl = (ref: number) =>
  `${ILIAS_ORIGIN}/ilias.php?baseClass=ilrepositorygui&cmdNode=yt:oa&cmdClass=ilObjFileGUI&cmd=sendfile&ref_id=${ref}`;
export const sessionUrl = (ref: number) => `ilias.php?baseClass=ilrepositorygui&cmd=infoScreen&ref_id=${ref}`;
export const permalinkUrl = (type: string, ref: number) => `${ILIAS_ORIGIN}/goto.php/${type}/${ref}`;

/** ILIAS sizes: decimal point, steps of 1000 ("1.35 KB", "345 Bytes"). */
export function iliasSize(bytes: number): string {
  if (bytes < 1000) return `${bytes} Bytes`;
  const [value, unit] = bytes < 1e6 ? [bytes / 1e3, "KB"] : [bytes / 1e6, "MB"];
  return `${value.toFixed(2).replace(/\.?0+$/, "")} ${unit}`;
}

export interface Shell {
  title: string;
  center: string;
  /** Footer permalink of the page's object. */
  permalink?: { type: string; ref: number };
  /** The content tab ("Inhalt", active) and the info tab, for repository containers. */
  tabs?: { cmdClass: string; ref: number };
}

const metabar = `<header><ul class="il-maincontrols-metabar" role="menubar" style="visibility: hidden" aria-label="Metaleiste" id="il_ui_fw_1000_1">
<li role="none"><a class="il-link link-bulky" href="${ILIAS_ORIGIN}"><span class="bulky-label">Hilfe</span></a></li>
<li role="none"><button class="btn btn-bulky" role="menuitem" aria-haspopup="true"><span class="il-avatar il-avatar-letter il-avatar-size-large" aria-label="Profilbild" role="img"><span class="abbreviation">ds</span></span><span class="bulky-label">Benutzermenü</span></button>
<div class="il-metabar-slates"><div class="il-maincontrols-slate disengaged"><div class="il-maincontrols-slate-content" data-replace-marker="content"><ul>
<li><a class="il-link link-bulky" href="${ILIAS_ORIGIN}/ilias.php?baseClass=ilDashboardGUI&amp;cmd=jumpToProfile"><span class="bulky-label">Profil und Privatsphäre</span></a></li>
<li><a class="il-link link-bulky" href="${ILIAS_ORIGIN}/ilias.php?baseClass=ilstartupgui&amp;cmd=doLogout&amp;rtoken=${LOGOUT_TOKEN}&amp;lang=de"><span class="bulky-label">Abmelden</span></a></li>
</ul></div></div></div></li>
</ul></header>`;

export function iliasPage(shell: Shell): string {
  const tabs = shell.tabs
    ? `<div id="ilTab" class="ilTabsHeader"><ul class="nav nav-tabs" role="tablist">
<li id="tab_view_content" class="active" role="presentation"><a href="ilias.php?baseClass=ilrepositorygui&amp;cmdNode=yt:ni&amp;cmdClass=${shell.tabs.cmdClass}&amp;cmd=view&amp;ref_id=${shell.tabs.ref}" role="tab">Inhalt</a></li>
<li id="tab_info_short" role="presentation"><a href="ilias.php?baseClass=ilrepositorygui&amp;cmdNode=yt:ni:fx&amp;cmdClass=ilInfoScreenGUI&amp;cmd=showSummary&amp;ref_id=${shell.tabs.ref}" role="tab">Info</a></li>
</ul></div>`
    : "";
  const permalink = shell.permalink
    ? `<script>
il.Util.addOnLoad(function() {
document.getElementById("il_ui_fw_1099_1").addEventListener('click', e => il.Footer.permalink.copyText("${permalinkUrl(shell.permalink.type, shell.permalink.ref).replace(/\//g, "\\/")}").then(() => il.Footer.permalink.showTooltip(e.target.nextElementSibling, 5000)));
});
</script>`
    : "";
  return `<!DOCTYPE html>
<html lang="de" dir="ltr">
<head><meta charset="utf-8" /><title>${esc(shell.title)} - ILIAS</title></head>
<body>
<div class="il-layout-page">
${metabar}
<main class="il-layout-page-content"><div class="ilTabsContentOuter">${tabs}
<div id="ilContentContainer"><div class="row"><div id="il_center_col" class="col-sm-12">
${shell.center}
</div></div></div></div></main>
<footer role="contentinfo"><div class="il-maincontrols-footer"><div class="il-footer-links"></div></div></footer>
</div>
${permalink}
</body>
</html>`;
}

/** Page-editor text: classes "ilc_…", which the container reader leaves out of its item check. */
export const pageText = (text: string) => `<div class="ilc_Paragraph ilc_text_block_Standard">${esc(text)}</div>`;

interface RowLook {
  url: string;
  icon: string;
  alt: string;
  properties: string[];
  alerts: string[];
  description: string;
  menu: string;
}

function look(node: TreeNode, day: DemoDay): RowLook {
  const base = { properties: [] as string[], alerts: [] as string[], description: "", menu: "" };
  switch (node.kind) {
    case "file":
      return { ...base, ...fileLook(node, day) };
    case "session":
      return {
        ...base,
        url: sessionUrl(node.ref),
        icon: `${SKIN}/icon_sess.svg`,
        alt: "Sitzung",
        properties: node.children.length ? [`Materialien zur Sitzung: ${node.children.length}`] : [],
      };
    case "folder":
      return { ...base, ...folderLook(node) };
    case "object":
      return { ...base, ...objectLook(node, day) };
  }
}

function fileLook(node: FileNode, day: DemoDay): Partial<RowLook> & Pick<RowLook, "url" | "icon" | "alt"> {
  const date = { date: addDaysText(day, node.modified.days), minute: node.modified.minute };
  const properties = [
    node.file.extension,
    iliasSize(node.file.bytes().length),
    iliasDateTime(date.date, date.minute, day.today),
  ];
  if (node.file.pages !== null) properties.push(`Anzahl Seiten: ${node.file.pages}`);
  if (node.version) properties.push(`Version: ${node.version}`);
  return {
    url: fileUrl(node.ref),
    icon: `${ILIAS_ORIGIN}/deliver.php/DEMOPREVIEW${node.ref}`,
    alt: "Datei",
    properties,
    alerts: node.modified.days >= -2 ? ["Neu"] : [],
    description: node.description ?? "",
  };
}

function folderLook(node: FolderNode): Partial<RowLook> & Pick<RowLook, "url" | "icon" | "alt"> {
  const alt = node.type === "grp" ? "Gruppe" : node.type === "copa" ? "Inhaltsseite" : "Ordner";
  const command = node.member ? "leave" : "join";
  const label = node.member ? "Mitgliedschaft beenden" : "Beitreten";
  const menu =
    node.type === "grp"
      ? `<div class="ilFloatRight"><div class="dropdown"><button class="btn btn-default dropdown-toggle" type="button" aria-haspopup="true" aria-expanded="false"><span class="caret"></span></button>
<ul class="dropdown-menu"><li><button class="btn btn-link" data-action="ilias.php?baseClass=ilrepositorygui&amp;cmd=${command}&amp;ref_id=${node.ref}">${label}</button></li></ul></div></div>`
      : "";
  return {
    url: permalinkUrl(node.type, node.ref),
    icon: `${SKIN}/icon_${node.type}.svg`,
    alt,
    description: node.description ?? "",
    menu,
  };
}

function objectLook(node: ObjectNode, day: DemoDay): Partial<RowLook> & Pick<RowLook, "url" | "icon" | "alt"> {
  const alt = { exc: "Übung", frm: "Forum", webr: "Weblink" }[node.type];
  const url =
    node.type === "webr"
      ? `ilias.php?baseClass=ilLinkResourceHandlerGUI&ref_id=${node.ref}&cmd=calldirectlink`
      : permalinkUrl(node.type, node.ref);
  const properties = node.due
    ? [`Abgabetermin: ${iliasDateTime(addDaysText(day, node.due.days), Math.min(node.due.minute, 1439), day.today)}`]
    : [];
  return { url, icon: `${SKIN}/icon_${node.type}.svg`, alt, properties, description: node.description ?? "" };
}

const addDaysText = (day: DemoDay, days: number) => addDays(day.today, days);

/** One list row; `rowPrefix` null renders the bare item box (session info pages have no list). */
export function row(node: TreeNode, day: DemoDay, parentRef: number, rowPrefix: string | null): string {
  const item = look(node, day);
  const properties = [
    ...item.properties.map((p) => `<span class="il_ItemProperty">${esc(p)}&nbsp;&nbsp;</span>`),
    ...item.alerts.map((p) => `<span class="il_ItemAlertProperty">${esc(p)}&nbsp;&nbsp;</span>`),
  ];
  const box = `<div class="ilContainerListItemOuter" data-list-item-id="lg_div_${node.ref}_pref_${parentRef}" id="lg_div_${node.ref}_pref_${parentRef}">
<div class="ilContainerListItemIcon "><img alt="${item.alt}" title="${item.alt}" src="${item.icon}" class="ilListItemIcon" /></div>
<div class="ilContainerListItemContent "><div class="il_ContainerListItem">
<div class="il_ContainerItemTitle form-inline"><h3 class="il_ContainerItemTitle"><a href="${esc(item.url)}" class="il_ContainerItemTitle">${esc(titleOf(node, day))}</a></h3></div>
${item.menu}
<div class="ilListItemSection il_Description">${esc(item.description)}</div>
${properties.length ? `<div class="ilListItemSection il_ItemProperties">${properties.join("")}</div>` : ""}
<div style="clear:both;"></div></div></div>
</div>`;
  return rowPrefix === null ? box : `<li id="item_row_${rowPrefix}-${node.ref}" class="ilCLI ilObjListRow">${box}</li>`;
}

/** Sessions show their date first: "12. Nov 2026, 10:15 - 11:45: Sitzung 3: …" ("Heute, …" on the day). */
export function titleOf(node: TreeNode, day: DemoDay): string {
  if (node.kind !== "session") return node.title;
  const [from, to] = [
    iliasDateTime(node.date, node.startMinute, day.today),
    iliasDateTime(node.date, node.endMinute, day.today),
  ];
  return `${from} - ${to.slice(to.lastIndexOf(" ") + 1)}: ${node.title}`;
}

export function block(index: number, title: string | null, rows: string, itemGroup?: number): string {
  const store = itemGroup
    ? ` data-store-url="./ilias.php?baseClass=ilcontainerblockpropertiesstoragegui&amp;cmd=store&amp;cont_block_id=itgr_${itemGroup}"`
    : "";
  const header = title
    ? `<div class="ilContainerBlockHeader"><h2 class="ilHeader ilContainerBlockHeader ">${esc(title)}</h2></div>`
    : "";
  return `<div id="bl_cntr_${index}" class="ilContainerBlock form-inline" data-behaviour="0"${store}>
${header}<ul class="ilContainerItemsContainer ">
${rows}
</ul></div>`;
}

/**
 * A page-editor table as Ovidius renders it: the head row, then the rows; every cell holds a paragraph, a link in it the editor's
 * `ilc_link_IntLink` to ILIAS itself and `ilc_link_ExtLink` elsewhere.
 */
export function pageTable(head: readonly string[], rows: readonly (readonly PageCell[])[]): string {
  const content = (cell: PageCell) => {
    if (typeof cell === "string") return esc(cell);
    const kind = cell.href.startsWith(ILIAS_ORIGIN) ? "IntLink" : "ExtLink";
    return `<a class="ilc_link_${kind}" rel="noopener" target="_blank" href="${esc(cell.href)}">${esc(cell.text)}</a>`;
  };
  const row = (cellClass: string, cells: readonly PageCell[]) =>
    `<tr>${cells.map((cell) => `<td class="ilc_table_cell_${cellClass}"><p class="ilc_Paragraph ilc_text_block_TableContent">${content(cell)}</p></td>`).join("")}</tr>`;
  return `<table class="ilc_table_StandardTable">${row("Cell2", head)}${rows.map((cells) => row("StandardCell1", cells)).join("")}</table>`;
}
