/**
 * ILIAS object types from a link and its icon, following the markup rules PFERD documents (MIT, github.com/Garmelon/PFERD):
 * permalink type, `target=`, sendfile/file_id, cmdClass, plugin icons, icon file name, icon alt text, baseClass.
 */
import { queryParam } from "../http/url";

/**
 * What an item is for the crawl: descend into folders (media pools and their folders too) and sessions, download files, ignore
 * the rest. A media pool's objects are `link`s (`mediaPool.ts`): they open their preview in ILIAS and are never downloaded.
 */
export type ItemKind = "file" | "folder" | "session" | "exercise" | "link" | "video" | "forum" | "test" | "other";

const COMMAND_CLASSES: Readonly<Record<string, string>> = {
  ilobjfilegui: "file",
  ilobjfoldergui: "fold",
  ilobjgroupgui: "grp",
  ilobjcoursegui: "crs",
  ilobjsessiongui: "sess",
  ilobjexercisegui: "exc",
  ilassignmentpresentationgui: "exc",
  ilobjforumgui: "frm",
  ilobjtestgui: "tst",
  iltestscreengui: "tst",
  "ilias\\test\\presentation\\testscreengui": "tst",
  ilobjlticonsumergui: "lti",
  ilobjcontentpagegui: "copa",
  ilobjmediacastgui: "mcst",
  ilobjcategorygui: "cat",
  ilobjwikigui: "wiki",
  ilobjsurveygui: "svy",
  ilobjbloggui: "blog",
  ilobjbookingpoolgui: "book",
  ilobjdatacollectiongui: "dcl",
  ilobjbibliographicgui: "bibl",
  ilobjindividualassessmentgui: "iass",
  ilobjcmixapigui: "cmix",
  ilobjitemgroupgui: "itgr",
  ilobjlinkresourcegui: "webr",
  ilobjmediapoolgui: "mep",
  ilobjlearningmodulegui: "lm",
  ilobjrootfoldergui: "root",
};
const BASE_CLASSES: Readonly<Record<string, string>> = {
  illinkresourcehandlergui: "webr",
  ilmediapoolpresentationgui: "mep",
  ilwikihandlergui: "wiki",
  illmpresentationgui: "lm",
  ilhtlmpresentationgui: "htlm",
  ilsahspresentationgui: "sahs",
  ilexercisehandlergui: "exc",
  ilmediacasthandlergui: "mcst",
};
const ICON_ALT: Readonly<Record<string, string>> = {
  datei: "file",
  file: "file",
  ordner: "fold",
  folder: "fold",
  sitzung: "sess",
  session: "sess",
  übung: "exc",
  exercise: "exc",
  weblink: "webr",
  "weblink-sammlung": "webr",
  forum: "frm",
  test: "tst",
  gruppe: "grp",
  group: "grp",
  kurs: "crs",
  course: "crs",
  "interaktives video": "xvid",
  inhaltsseite: "copa",
  "content page": "copa",
  mediacast: "mcst",
  medienpool: "mep",
  "media pool": "mep",
  kategorie: "cat",
  category: "cat",
  umfrage: "svy",
  survey: "svy",
  wiki: "wiki",
};
const KINDS: Readonly<Record<string, ItemKind>> = {
  file: "file",
  fold: "folder",
  grp: "folder",
  copa: "folder",
  itgr: "folder",
  mep: "folder",
  mepfold: "folder",
  sess: "session",
  exc: "exercise",
  webr: "link",
  xvid: "video",
  mcst: "video",
  xoct: "video",
  mob: "video",
  frm: "forum",
  tst: "test",
};
/** Shown only inside a media pool: its content snippets (icon `icon_pg.svg`, measured 12.11.2026). */
const POOL_ONLY = ["pg"];

/** ILIAS short type ("file", "fold", "sess", "xvid", …) or "" when nothing identifies it. */
export function iliasTypeOf(url: string, iconSrc: string, iconAlt: string): string {
  const permalink = /\/goto\.php\/([a-z]+)\/\d+/.exec(url) ?? /[?&]target=([a-z]+)_\d+/.exec(url);
  if (permalink) return permalink[1] ?? "";
  if (/[?&]cmd=sendfile\b/i.test(url) || /[?&]file_id=/i.test(url)) return "file";
  if (/[?&]cmd=calldirectlink\b/i.test(url)) return "webr";
  const baseClass = (queryParam(url, "baseClass") ?? "").toLowerCase();
  if (baseClass === "ilobjplugindispatchgui")
    return /icon_(x[a-z0-9]+)\.svg/i.exec(iconSrc)?.[1]?.toLowerCase() ?? "plugin";
  const commandClass = (queryParam(url, "cmdClass") ?? "").toLowerCase();
  const fromClass = COMMAND_CLASSES[commandClass];
  if (fromClass) return fromClass;
  const icon = /\/icon_([a-z0-9]+)\.svg/i.exec(iconSrc)?.[1];
  if (icon) return icon.toLowerCase();
  const fromAlt = ICON_ALT[iconAlt.trim().toLowerCase()];
  if (fromAlt) return fromAlt;
  return BASE_CLASSES[baseClass] ?? "";
}

export function itemKindOf(type: string): ItemKind {
  return KINDS[type] ?? "other";
}

const KNOWN_TYPES: ReadonlySet<string> = new Set([
  ...Object.keys(KINDS),
  ...Object.values(COMMAND_CLASSES),
  ...Object.values(BASE_CLASSES),
  ...Object.values(ICON_ALT),
  ...POOL_ONLY,
]);

/**
 * A type ILIAS has shown on Ovidius or PFERD documents. Anything else (a new plugin, a renamed icon, "" when nothing said) still
 * becomes an item, and the sync and the canary count it, so a new kind of object is noticed.
 */
export function isKnownItemType(type: string): boolean {
  return KNOWN_TYPES.has(type);
}

/**
 * ref_id from a permalink or `target=<type>_<ref>`, else the last `ref_id=`: a test links `ref_id=<course>&ref_id=<test>`, and
 * PHP keeps the last value. Null without any.
 */
export function refIdOf(url: string): string | null {
  const permalink = /\/goto\.php\/[a-z]+\/(\d+)/.exec(url) ?? /[?&]target=[a-z]+_(\d+)/.exec(url);
  if (permalink) return permalink[1] ?? null;
  const all = [...url.matchAll(/[?&]ref_id=(\d+)/g)];
  return all[all.length - 1]?.[1] ?? null;
}
