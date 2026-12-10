# ILIAS 10.12 and Alma markup: measured facts

What the readers in `src/ilias`, `src/login` and `src/alma` rely on, with the date it was seen. Source: real pages of Ovidius
(ILIAS 10.12) and Alma (HISinOne) at the University of Tübingen, structure only, captured for the Obsidian plugin
`studium-autopilot/ecoba` in October and November 2026. Facts marked **unverified** come from templates, PFERD or reasoning,
not from a real page; the readers treat them cautiously (fail closed). When a real page contradicts this file, fix the reader,
add a fixture, and update the entry and its date.

## ILIAS pages and redirects
- **Logged-in page** (10/2026): metabar `ul.il-maincontrols-metabar`, content in `#il_center_col`, permalink in the footer
  script `il.Footer.permalink.copyText("…goto.php/<type>/<ref>")`. Pages are 100 to 200 KB.
- **Expired session** (10/2026): 302 to `login.php?…cmd=force_login`. The login page has the metabar with `login.php` language
  links, `#shib_login_link` and `form[name=formlogin]`.
- **No access, and objects that don't exist** (10/2026): redirect to the start page `goto.php/root/1` with
  `div.alert.alert-danger` "Sie haben keine Berechtigung, auf das Objekt zuzugreifen." A start page without a message for a
  requested object is read as `not-found` (**unverified** whether ILIAS ever does that; it is the safe reading).
- **Permalinks** (17.10.2026): `goto.php/fold|grp|crs/<ref>` redirects twice, `ilias.php?baseClass=ilrepositorygui&ref_id=<ref>`
  once. Content pages (`copa`) answer that repository URL with HTTP 500; they stay on `goto.php/copa/<ref>`.
- **No caching headers** (10/2026): neither `Last-Modified` nor `ETag`, and folders show no change date. Unchanged folders can't
  be skipped; the crawl has to fetch them.
- **Logout link** (10/2026): in the metabar's user menu, `ilias.php?baseClass=ilstartupgui&cmd=doLogout&rtoken=…`.

## ILIAS items
- **Files** (10/2026) link straight to `ilias.php?…cmdClass=ilObjFileGUI&cmd=sendfile&ref_id=<ref>` (200 with
  `Content-Disposition`). `goto.php/file/<ref>/download` redirects there once (302).
- **Properties** (10/2026): the first is the file type (`pdf`), then the size `1.11 MB` (point as decimal mark, steps of 1000),
  the change date `12. Okt 2026, 09:31` or `Heute, 09:31` / `Gestern, 11:47`, and for PDFs `Anzahl Seiten: 15`. Classes
  `.il_ItemProperty`, alerts such as "Neu" in `.il_ItemAlertProperty`, description `.il_Description`.
- **Descriptions: list text and page header** (completeness scan of 30.11.2026, 158 pages): the list's `.il_Description` is
  ILIAS's list text, the description cut at about 125 characters with "…" (also mid-word). The object's own page shows it in
  full in the page header above the tabs: `div.media.il_HeaderInner` holds `img#headerimage`, the title in
  `h1.il-page-content-header.ilHeader` and, in `div.media-body`, `div.ilHeaderDesc` with the description as plain text (no
  markup inside; empty when there is none). 146 of the 158 pages had that `div`, 12 none. Three folders had a description
  longer than the list text; 9 folders, 3 groups and 2 content pages a short one the list already held whole; courses, sessions
  and media pools none. The `div.ilHeaderDesc` in the login page's `.ilFormHeader` belongs to a form, not to a page header.
- **Item ids** (10/2026): `<li id="item_row_<block>-<ref>">` and `data-list-item-id="lg_div_<ref>_pref_<parent>"`. Title link
  `a.il_ContainerItemTitle` inside `.ilContainerListItemOuter`. A file's icon is a preview image with `alt="Datei"`.
- **Sessions** (10/2026) link to their info page (`cmd=infoScreen`), which lists the materials as a normal item list. On the
  course page they are collapsed with the property "Materialien zur Sitzung: 3"; sessions without any property had empty info
  pages in every measurement (17.10.2026). An expanded session nests its items under the session row (**unverified**, rebuilt).
- **Interactive video** (10/2026) is a plugin: type `xvid`, `ilObjPluginDispatchGUI&cmd=forward`, no file behind it. Videos in
  page content sit in `figure.ilc_media_cont_MediaContainer` with a `deliver.php` URL that carries a token (type `mob`).
- **Object groups** (seen 03.11.2026): a block whose `data-store-url` contains `ilcontainerblockpropertiesstoragegui` and
  `cont_block_id=itgr_<ref>`, heading in `.ilContainerBlockHeader`.
- **Groups** (10/2026): the item menu offers "Beitreten" (`cmd=join`) or "Mitgliedschaft beenden" (`cmd=leave`). Non-members see
  only the join page.
- **"Meine Kurse und Gruppen"** (10/2026): `ilias.php?baseClass=ilmembershipoverviewgui`, UI element Standard Item
  (`.il-std-item`, title `.il-item-title a`), type from the icon. Grouped by location by default (09.11.2026): courses under their
  study programme ("… – Bachelor Hauptfach"), groups under their parent course (title with module code and semester) or folder
  ("Übungen"); no semester headings. The news page (`cmd=jumpToNews`) covers only the student's favourites, so it is no hint of
  what changed.
- **Content pages** with a file list: `a.ilc_flist_a_FileListItemLink` with `file_id` (**unverified**, rebuilt after the page
  editor's classes and PFERD).
- **Links in page-editor text** (09.11.2026, three real pages; the completeness scan of 23.11.2026): `a.ilc_link_ExtLink` with
  an absolute `href`, also for ILIAS's own objects (`…/goto.php/crs/<ref>`); a week plan links the recording of each row in a
  cell of its own, the same text in several rows. `a.ilc_link_IntLink` with a relative `href` was not seen (**unverified**); the
  reader resolves one against the page's address, as a browser without `<base>` does. A section the teacher gave a link
  (completeness scan of 25.11.2026, two folders) is itself the link: `<a style="display:block;" target="_blank" href="…"
  class="ilc_section_<style> ilCOPageSection">` around its paragraphs, with no link inside them. One such section held only a
  blank paragraph (`ilc_text_block_Mnemonic` with `<strong>&nbsp;</strong>`), so no text of it shows in the reader. Read live on
  28.11.2026 with its stylesheets: `a.ilc_section_Block` has margins and padding only (`content.css`), the Ovidius skin sets
  `a.ilCOPageSection { color: inherit; text-decoration: inherit }`, and `ilc_text_block_Mnemonic` has no rule, so the page shows a
  blank gap about a line high; empty paragraphs and an empty heading stand around it.
- **Empty containers** (**unverified**): no captured page shows an empty folder, and ILIAS shows no marker the reader could
  check. "Empty" therefore means a recognised page of the requested object whose centre column has no object link at all. Tile
  view and news blocks in the centre column were not seen; they read as `unknown`.
- **Exercises**: Ovidius had none to capture in 10/2026. Not read in v1.

## ILIAS media pools (12.11.2026, two real pools, read-only)
- **Addresses:** a course lists a pool as `ilias.php?baseClass=ilMediaPoolPresentationGUI&ref_id=<ref>&cmd=` (icon `icon_mep.svg`,
  alt "Medienpool"). `goto.php/mep/<ref>` redirects to the root folder's view
  (`ilias.php?baseClass=ilmediapoolpresentationgui&cmdNode=…&cmdClass=ilObjMediaPoolGUI&ref_id=<ref>`). A pool folder's page is
  `ilias.php?baseClass=ilmediapoolpresentationgui&cmdClass=ilObjMediaPoolGUI&cmd=listMedia&ref_id=<ref>&mepitem_id=<folder id>`,
  which works without `cmdNode`. The root's item id is `1`. Every pool page carries the pool's permalink `goto.php/mep/<ref>`.
- **Table:** one `table#mepfold<obj id>` in `#il_center_col`, rows `tr.ilMepListRow` with four cells: checkbox, icon, title,
  actions (empty for students). A folder's page has `ol.breadcrumb` with the pool (`mepitem_id=1`) and the folders down to itself,
  each a `cmd=listMedia` link with `ref_id` and `mepitem_id`; the root's page has none.
  - Folder row: `icon_fold.svg`, title link `…cmd=listMedia&ref_id=<ref>&mepitem_id=<id>&mep_mode=listMedia&id=<id>`.
  - Media object row: `div.ilMediaPoolPreviewThumbnail img` with `icon_mob.svg` and the file name as `alt`; title link
    `<a href="" onclick="il.MediaPool.preview('<id>'); return false;">`; then `div.il_info`: "Standardansicht", "Lokale Datei:
    <file> (0 Bytes), Format: video/mp4". The size is always "0 Bytes"; name and format are real (video/mp4, also for m4v).
  - Content snippet row: `icon_pg.svg`, the same preview link, no `il_info`.
  - Measured pools hold folders only directly under the root (13 folders of 4 to 35 videos); the reader reads folders on a
    folder's page too.
- **Footer:** "(1 - 13 von 13)" in `span.ilTableFootLight`, above and below the table (`.ilTableNav`). Paging was seen only on the
  pool's "allMedia" table: its next-page link carries `mepall_table_nav=:asc:40` (40 rows with the measuring account's setting).
  The reader expects the same `…_table_nav=…:<offset>` link on folder tables (**unverified**). The "Zeilen" menu links
  `mepfold_trows=<n>` change the account's rows-per-page setting: never requested.
- **Preview:** `…cmd=showPreview&ref_id=<ref>&mepitem_id=<id>` is a small page with `<video><source src="…/deliver.php/<token>">`
  (also for a snippet). The app links that page and never requests it.
- **Empty pool** (**unverified**, none seen): read as the table without `ilMepListRow`, whose body holds only a one-cell message
  row (as ILIAS's other tables show "Keine Einträge"), and no footer or a total of 0.
- **Thumbnails** (**unverified**): an image object may show a thumbnail instead of `icon_mob.svg`; its row then has no type the
  reader knows (`""`) and is counted as unknown, still an item with its preview link.

## ILIAS calendar (19.10.2026)
- `ilias.php?baseClass=ilDashboardGUI&cmd=jumpToCalendar` redirects to the calendar page (`cmdClass=ilcalendarinboxgui`).
- The button "Abonnieren" has only an id; a page script holds the modal's address as `"ajaxRenderUrl":"…"` with
  `cmdClass=ilcalendarsubscriptiongui&cmd=getModalForSubscription` (JSON string, `&amp;` inside).
- The modal comes as an HTML fragment `<dialog class="c-modal il-modal-roundtrip">` with the feed links in `input value` and
  `a href`, to `calendar.php` with `limited=0` (everything) or `limited=1` (no events older than 30 days). Both carry the same
  token.
- ILIAS creates the token the first time the modal opens; later opens show the same one.
- That ILIAS cuts a feed off at 1 MB comes from the plugin's notes (**unverified** here); the reader prefers `limited=1`.

## Shibboleth IdP (idp.uni-tuebingen.de)
- **Login form** (public page, 10/2026): reached from `shib_login.php`; relative action, POST; fields `j_username`, `j_password`,
  checkboxes `donotcache` and `_shib_idp_revokeConsent`, button `_eventId_proceed`.
- **SAML response** (10/2026, values not kept): an auto-submit form to ILIAS with `RelayState` and `SAMLResponse`; the action is
  encoded with character references.
- **Rejected password** (**unverified**): deliberately never tried. The fixture is rebuilt after the Shibboleth IdP template:
  the form again plus an element with an `error` class.
- **Consent and MFA** (**unverified**, never seen): anchors from the Shibboleth IdP templates (id `attributeRelease…`, control
  `_shib_idp_consentOptions`) and from MFA forms (`#fudiscr-form`, `fudis_otp_input`, `j_tokenNumber`, `otp`).

## Alma (HISinOne, 18.10.2026, once, structure only)
- **Login form**: `#mobileLoginForm`, action `https://alma.uni-tuebingen.de:443/alma/rds?…category=auth.login`, hidden
  `userInfo` and `ajax-token`, username `asdf`, password `fdsa`. `#loginForm` is empty.
- **Logged in**: every logged-in page also carries the hidden `#sessionTimeoutLoginForm` (asdf, fdsa) and the sentence about an
  expired session. Logged in shows only as a link with `category=auth.logout`.
- **Logout**: `rds?state=user&type=4&category=auth.logout` ends the session (checked 18.10.2026); the page's own link uses
  `type=3`.
- **Rejected login**: seen with an invented username only. The form comes back under `.error_infobox` with "Ihre Anmeldung war
  leider nicht erfolgreich …". A real account with a wrong password is **unverified**.
- **Timetable** (19.10.2026, logged in, link not changed): the hidden dialog "Daten für iCalendar (ics) exportieren" is already in
  the page. The link (`…/individualTimetableCalendarExport.faces?user=…&hash=…&termgroup=`, with `:443`) is the text of the
  read-only `textarea …:ical:cal_add` and its `data-page-permalink`. "Sicherheitsmaßnahmen erneuern" in the same dialog replaces
  the key; nothing there is ever submitted.
- **Maintenance, MFA, consent**: never seen; the fixtures are invented (**unverified**).

## Calendar feeds (ICS, one real feed each, stored 03.11.2026; dead links 09.11.2026)
- **Alma** (`PRODID:-//HISinOne - HIS eG//iCal4j 3.0.6//EN`): CRLF, folded by characters at 75. One VEVENT per weekly date
  of a course: `RRULE:FREQ=WEEKLY;UNTIL=<local time, no Z>;INTERVAL=1;BYDAY=<DTSTART's weekday>`, cancelled dates as
  `EXDATE;TZID=Europe/Berlin:` comma lists at the series' start time; single dates without RRULE; a course split into two
  series when its room or time changes. Every time `TZID=Europe/Berlin`, with a full VTIMEZONE (RDATE history). `CATEGORIES`
  holds the course type ("Vorlesung", "Einführungskurs"); titles start with the module code and name no kind. `URL` is the
  course's public page (`startFlow.xhtml?_flowId=detailView-flow&unitId=…&periodId=…`); also `GEO`, rarely `DESCRIPTION`.
  Not seen: RECURRENCE-ID, STATUS, RDATE, DURATION, COUNT, all-day dates, UTC times. Alma's public catalogue (EcoBA courses)
  lists only the rhythms "wöchentlich", "14-täglich" and "Einzeltermin".
- **ILIAS** (`PRODID:-//ilias.de/NONSGML ILIAS Calendar V4.4//EN`, `METHOD:PUBLISH`, `X-WR-TIMEZONE:Europe/Berlin`): CRLF, folded
  by characters, `\,` the only escape. Single events only (no RRULE, EXDATE or RECURRENCE-ID): sessions (`sess`, no suffix),
  course dates (`crs`, "(Kursbeginn)", "(Kurs startet)", "(Kurs endet)", "(Kursende)") and group dates (`grp`, "(Beginn der
  Anmeldung)", "(Ende der Anmeldung)", "(Gruppe startet)", "(Gruppe endet)"), timed in `TZID=Europe/Berlin` or `VALUE=DATE`.
  The VTIMEZONE is a complete Berlin zone with summer time. `URL;VALUE=URI:` is always `goto.php/<type>/<ref>`.
  `DESCRIPTION` values can contain **bare LF** line breaks, and the text after one can read like a property ("Ort: …").
  **No exercise (`exc`) event** has been seen yet; the deadline shape comes from the plugin (**unverified**).
- **Dead links** (invented token, one request each): ILIAS `calendar.php` answers 200 `text/html` with an empty body; Alma's export
  answers 200 `text/calendar` with a complete calendar that holds only the VTIMEZONE and no event.

## Fixtures
All pages are invented with the structure of the real ones; no real names, numbers or passwords. Most are byte-identical copies
of the plugin's test pages, so their German header comments name the plugin's file and test names. The pages at the end are
anonymised real ones: five of 09.11.2026 for the completeness test (`src/documents/completeness.test.ts`), three media pool pages
of 12.11.2026 for the pool reader (`src/ilias/mediaPool.test.ts`).

| File | Plugin original | Kind |
|---|---|---|
| `ilias-pages/course.html` | `ilias-seiten/kurs.html` | measured structure; expanded session rebuilt |
| `ilias-pages/folder.html` | `ilias-seiten/ordner.html` | measured structure |
| `ilias-pages/session.html` | `ilias-seiten/sitzung.html` | measured structure |
| `ilias-pages/group-folder.html` | `ilias-seiten/gruppenordner.html` | measured structure |
| `ilias-pages/memberships.html` | `ilias-seiten/mitgliedschaften.html` | measured structure |
| `ilias-pages/content-page.html` | `ilias-seiten/inhaltsseite.html` | rebuilt (page editor, PFERD) |
| `ilias-pages/no-access.html` | `ilias-seiten/kein-zugriff.html` | measured structure |
| `ilias-pages/dashboard.html` | `ilias-seiten/dashboard.html` | measured structure |
| `ilias-pages/other-account.html` | `ilias-seiten/anderes-konto.html` | measured structure (metabar user menu with logout) |
| `ilias-pages/calendar.html` | `ilias-seiten/kalender.html` | measured structure |
| `ilias-pages/calendar-subscription.html` | `ilias-seiten/kalender-abo.html` | measured structure, token invented |
| `ilias-pages/ilias-login.html` | `ilias-seiten/anmeldung-ilias.html` | measured structure |
| `ilias-pages/idp-login.html` | `ilias-seiten/idp-anmeldung.html` | measured form, rest shortened |
| `ilias-pages/idp-rejected.html` | `ilias-seiten/idp-fehler.html` | rebuilt (IdP template) |
| `ilias-pages/saml-post.html` | `ilias-seiten/saml-weiterleitung.html` | measured field names and target, values invented |
| `ilias-login/idp-form.html` | `ilias-netz/idp.html` | public page |
| `ilias-login/ilias-login.html` | `ilias-netz/login.html` | public page |
| `ilias-login/saml-post.html` | `ilias-netz/saml-post.html` | rebuilt |
| `alma/start-anonymous.html` | `alma-konto/start-anonym.html` | measured structure |
| `alma/start-logged-in.html` | `alma-konto/nach-anmeldung.html` | measured structure |
| `alma/login-rejected.html` | `alma-konto/anmeldung-fehler.html` | measured with an invented username |
| `alma/timetable.html` | `alma-konto/stundenplan.html` | measured structure, link invented |
| `alma/maintenance.html`, `alma/mfa.html`, `alma/consent.html` | `alma-konto/wartung.html`, `zwei-faktor.html`, `zustimmung.html` | invented |
| `ics/alma-timetable.ics` | – | a real Alma feed of 03.11.2026, bytes kept (`*.ics -text`); titles, rooms, ids, links and coordinates invented, descriptions as Alma wrote them |
| `ics/ilias-calendar.ics` | – | 13 of the 57 events of a real ILIAS feed of 03.11.2026 (every kind, both descriptions with bare LFs), bytes kept; titles, descriptions, ids and links invented |
| `ilias-pages/course-objects.html` | – | a real course page of 09.11.2026 (forums, weblinks, media pool, joinable groups, a password line in the page text), centre column kept in the frame of `course.html`; every word except ILIAS's labels, every number, link and token invented |
| `ilias-pages/course-tools.html` | – | the same for a course with a test, an LTI tool, content pages and a forum |
| `ilias-pages/groups-closed.html` | – | the same for a folder with files and closed groups that ILIAS lists without a link |
| `ilias-pages/content-page-accordion.html` | – | the same for a content page whose text sits in an accordion |
| `ilias-pages/videos.html` | – | the same for a folder of 29 interactive videos |
| `ilias-pages/media-pool.html` | – | a real media pool's root of 12.11.2026, shortened to 3 of its 13 folders; every word except ILIAS's labels, every number, file name and link invented |
| `ilias-pages/media-pool-folder.html` | – | the same for one folder of that pool, 3 of its videos (folder ids as in the root) |
| `ilias-pages/media-pool-snippet.html` | – | the same for another pool whose root holds one content snippet |

Not copied because v1 doesn't read them: the plugin's exercise pages, course page text and Alma grades and enrolments
(`tests/daten/ilias-seiten/uebung*.html`, `kursseite.html`, `tests/daten/alma-konto/leistungen-*.html`, `belegungen-*.html`).
