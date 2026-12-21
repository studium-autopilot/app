/** Synthetic ILIAS HTML page builders (course/folder listings and memberships) for document sync tests. */
import { withPageHeader } from "../ilias/testing";
import { I } from "./fakeIlias";

export interface PageItem {
  ref: string;
  type: "fold" | "file" | "sess" | "grp" | "copa" | "exc" | "frm" | "tst" | "mep";
  title: string;
  /** Shown properties; files default to "pdf, 1.2 MB, 12. Okt 2026, 09:31". */
  props?: string[];
  description?: string;
  /** A group the student isn't in: its menu offers "join". */
  join?: true;
  /** Listed without a link, as ILIAS shows closed groups. */
  unlinked?: true;
}

const ICONS: Readonly<Record<PageItem["type"], string>> = {
  fold: "Ordner",
  file: "Datei",
  sess: "Sitzung",
  grp: "Gruppe",
  copa: "Inhaltsseite",
  exc: "Übung",
  frm: "Forum",
  tst: "Test",
  mep: "Medienpool",
};

function itemLink(item: PageItem): string {
  if (item.type === "file")
    return `${I}/ilias.php?baseClass=ilrepositorygui&amp;cmdNode=yt:oa&amp;cmdClass=ilObjFileGUI&amp;cmd=sendfile&amp;ref_id=${item.ref}`;
  if (item.type === "sess") return `${I}/ilias.php?baseClass=ilrepositorygui&amp;cmd=infoScreen&amp;ref_id=${item.ref}`;
  if (item.type === "mep") return `${I}/ilias.php?baseClass=ilMediaPoolPresentationGUI&amp;ref_id=${item.ref}&amp;cmd=`;
  return `${I}/goto.php/${item.type}/${item.ref}`;
}

/**
 * A container page as ILIAS 10 renders it (structure of folder.html), with the permalink of `type`/`ref` and `pageHtml` as the
 * page-editor content above the items; `headerDescription` adds the page header with that description (`ilias-markup.md`).
 */
export function containerPage(
  ref: string,
  type: string,
  items: readonly PageItem[],
  pageHtml = "",
  headerDescription?: string,
): string {
  const page = itemsPage(ref, type, items, pageHtml);
  return headerDescription === undefined ? page : withPageHeader(page, headerDescription);
}

function itemsPage(ref: string, type: string, items: readonly PageItem[], pageHtml: string): string {
  const rows = items.map((item) => {
    const props = item.props ?? (item.type === "file" ? ["pdf", "1.2 MB", "12. Okt 2026, 09:31"] : []);
    const properties = props.length
      ? `<div class="ilListItemSection il_ItemProperties">${props.map((p) => `<span class="il_ItemProperty">${p}&nbsp;&nbsp;</span>`).join("")}</div>`
      : "";
    const block = item.type === "sess" ? "sess" : "_other";
    const title = item.unlinked
      ? item.title
      : `<a href="${itemLink(item)}" class="il_ContainerItemTitle">${item.title}</a>`;
    const description = item.description ? `<div class="il_Description">${item.description}</div>` : "";
    const join = item.join
      ? `<div class="il_ItemActions"><a href="${I}/ilias.php?baseClass=ilrepositorygui&amp;cmd=join&amp;ref_id=${item.ref}">Beitreten</a></div>`
      : "";
    return `<li id="item_row_${block}-${item.ref}" class="ilCLI ilObjListRow">
<div class="ilContainerListItemOuter" data-list-item-id="lg_div_${item.ref}_pref_${ref}" id="lg_div_${item.ref}_pref_${ref}">
<div class="ilContainerListItemIcon"><img alt="${ICONS[item.type]}" src="./images/standard/icon_${item.type}.svg" class="ilListItemIcon" /></div>
<div class="ilContainerListItemContent"><div class="il_ContainerListItem"><div class="il_ContainerItemTitle form-inline"><h3 class="il_ContainerItemTitle">
${title}</h3></div>${description}${properties}${join}</div></div></div></li>`;
  });
  return `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8" /><title>Test</title></head><body><div class="il-layout-page">
<header><ul class="il-maincontrols-metabar" role="menubar"><li role="none"><button class="btn btn-bulky">Benutzermenü</button></li></ul></header>
<main class="il-layout-page-content"><div id="ilContentContainer"><div class="row"><div id="il_center_col" class="col-sm-12">
<!--COPage-PageTop-->${pageHtml}
<div id="bl_cntr_1" class="ilContainerBlock form-inline"><ul class="ilContainerItemsContainer">${rows.join("\n")}</ul></div>
</div></div></div></main></div>
<script>il.Util.addOnLoad(function() { document.getElementById("x").addEventListener('click', e => il.Footer.permalink.copyText("${I}/goto.php/${type}/${ref}")); });</script>
</body></html>`;
}

export interface MembershipEntry {
  ref: string;
  type: "crs" | "grp";
  title: string;
  description?: string;
  /** The "Veranstaltungszeitraum" text, e.g. "12. Okt 2026 - 5. Feb 2027". */
  period?: string;
}

/** "Meine Kurse und Gruppen" in the structure of memberships.html (and the measured course period property). */
export function membershipsPage(entries: readonly MembershipEntry[], heading = "Wintersemester 2026/27"): string {
  const items = entries.map(
    (entry) => `<li class="il-std-item-container"><div class="il-item il-std-item"><div class="media">
<div class="media-left"><img class="icon custom medium" src="./images/standard/icon_${entry.type}.svg" alt="${entry.type === "crs" ? "Kurs" : "Gruppe"}"/></div>
<div class="media-body"><h4 class="il-item-title"><a href="${I}/goto.php/${entry.type}/${entry.ref}">${entry.title}</a></h4>
${entry.description ? `<div class="il-item-description">${entry.description}</div>` : ""}
${entry.period ? `<hr class="il-item-divider" /><div class="row"><div class="col-md-6 il-multi-line-cap-3"><span class="il-item-property-name">Veranstaltungszeitraum</span><span class="il-item-property-value">${entry.period}</span></div></div>` : ""}</div></div></div></li>`,
  );
  return `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8" /><title>Meine Kurse</title></head><body><div class="il-layout-page">
<header><ul class="il-maincontrols-metabar" role="menubar"><li role="none"><button class="btn btn-bulky">Benutzermenü</button></li></ul></header>
<main class="il-layout-page-content"><div id="ilContentContainer"><div class="row"><div id="il_center_col" class="col-sm-12">
<div class="il-panel-listing-std-container"><h2>${heading}</h2><div class="il-item-group"><div class="il-item-group-items"><ul>${items.join("\n")}</ul></div></div></div>
</div></div></div></main></div></body></html>`;
}
