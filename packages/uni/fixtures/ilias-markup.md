# ILIAS 10.12 and Alma markup: measured facts

Measured anchors from Ovidius (ILIAS 10.12) and Alma (HISinOne) at the University of Tübingen (Oct–Nov 2026). Items marked **unverified** were not seen live; readers fail closed on them.

## ILIAS
- **Page anchors:** metabar `ul.il-maincontrols-metabar`, centre `#il_center_col`, footer permalink `il.Footer.permalink.copyText("…goto.php/<type>/<ref>")`, logout in metabar `cmd=doLogout`. Expired session redirects to `login.php?…cmd=force_login` (`#shib_login_link`, `form[name=formlogin]`). No access redirects to `goto.php/root/1` with `div.alert.alert-danger`.
- **Permalinks & caching:** `copa` answers `ilrepositorygui&ref_id=` with 500, so it stays on `goto.php/copa/<ref>`. No `Last-Modified`/`ETag` on folders.
- **Items:** `.ilContainerListItemOuter`, `a.il_ContainerItemTitle`, `.il_Description` (list text cut ~125 chars; full description sits in `div.media.il_HeaderInner div.ilHeaderDesc`), `.il_ItemProperty` (type, size `1.11 MB` base-1000, date `12. Okt 2026, 09:31` / `Heute` / `Gestern`). Files link to `cmd=sendfile&ref_id=`, sessions to `cmd=infoScreen`, interactive videos (`xvid`) to `ilObjPluginDispatchGUI`, page videos (`mob`) sit in `figure.ilc_media_cont_MediaContainer`. Groups signal membership via `cmd=join`/`cmd=leave` in item menu.
- **Memberships:** `baseClass=ilmembershipoverviewgui`, `.il-std-item` / `.il-item-title a`.
- **Media pools:** `table#mepfold<id>`, rows `tr.ilMepListRow`, folder breadcrumbs `ol.breadcrumb`, preview `il.MediaPool.preview('<id>')`, footer `span.ilTableFootLight` `(from - to von total)`. Never follow `mepfold_trows=` links (changes account setting).
- **Calendar:** `jumpToCalendar` → script `"ajaxRenderUrl"` (`getModalForSubscription`) → modal with `calendar.php?client_id=…&token=…&limited=1`.
- **Empty containers (unverified):** recognised page of the object with no object links in `#il_center_col`.

## Shibboleth IdP (`idp.uni-tuebingen.de`)
- Login POST form: `j_username`, `j_password`, `donotcache`, `_shib_idp_revokeConsent`, `_eventId_proceed`.
- SAML auto-POST form to `ovidius.uni-tuebingen.de/Shibboleth.sso/SAML2/POST` with `RelayState` & `SAMLResponse`.
- Rejection (`.error`), consent (`#attributeRelease`, `_shib_idp_consentOptions`), MFA (`#fudiscr-form`, `fudis_otp_input`): **unverified**.

## Alma (`alma.uni-tuebingen.de`)
- **Login:** `#mobileLoginForm` POST to `/alma/rds?…category=auth.login` (`userInfo`, `ajax-token`, `asdf`, `fdsa`). Logged-in pages always carry hidden `#sessionTimeoutLoginForm`; logged in shows only via `category=auth.logout`. Logout via `rds?state=user&type=4&category=auth.logout`.
- **Timetable:** hidden iCal dialog holds `textarea …:ical:cal_add` & `data-page-permalink` (`individualTimetableCalendarExport.faces?user=…&hash=…&termgroup=`).
- **Meine Studiengänge** (`studyService/start.xhtml`, 29.12.2026, one account): opens on another tab; form `studyserviceForm` with its hidden fields and the button `studyserviceForm:stgStudent_TabBtn` (its `name` differs) opens it. Blocks `…fieldsetDegreeProgram_<n>` with a heading (`Bachelor - Erststudium`) and a table; cells by id ending `subjectOutputtext`, `subjectIndicatorOutputtext` (`Hauptfach`), `examinationVersionOutputtext` (`Prüfungsordnungsversion <year>`), `studysemesterOutputtext` (`3,0`). `Nebenfach`, Lehramt and two degrees: **unverified**. The first answer carries birth data and the matriculation number.
- **Belegungen:** `div#…:termResult`; empty text or `div.datatable` units captioned `Prüfung: …` with `Ihr aktueller Status:` and `Semester der Leistung:`.

## ICS feeds
- **Alma:** CRLF, folded at 75 chars, `RRULE:FREQ=WEEKLY;UNTIL=<local>;INTERVAL=1;BYDAY=…`, `EXDATE;TZID=Europe/Berlin:` comma lists, `CATEGORIES` holds course kind, `URL` is Alma course detail page. Dead link returns 200 calendar with VTIMEZONE only.
- **ILIAS:** CRLF, `\,` escapes, single events only (`sess`, `crs`, `grp`), `URL;VALUE=URI:…/goto.php/<type>/<ref>`. `DESCRIPTION` can contain bare LF line breaks. Dead link returns 200 empty HTML.
