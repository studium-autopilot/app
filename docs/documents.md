# Documents (`packages/uni/src/documents`)

Mirrors the student's ILIAS files into the student's folder in **exact ILIAS folder order**, tracking "neu" and changed PDF pages.

## Tree and Names
- Top folder uses the catalog title (course titles may contain join passwords).
- Non-file objects (links, forums, tests, exercises, videos, unjoined groups, unknown types) are stored as `ItemRow` so nothing on ILIAS is lost.

## Sync
- After a stop (no login, a 429/5xx, no network), requests already waiting for a throttle slot may still go out, and a listing already running finishes, its further requests (a content tab's hops, a media pool's further pages) included, within the throttle's limits.
- A listing that needs a second request (a content tab) can still see ILIAS after a page asked later: a file ILIAS moves in that moment can land in its old folder until either folder's next listing, which an hour's revisit after a change brings.

## States, Page Diffs, Course Pages and Text Changes
- **Course pages:** teacher text is cut from the first password marker (`"(Passwort steht in ILIAS)"`) in any paragraph, list, cell or column, and password-bearing URLs (`pwd=`, userinfo) are stripped.
- **Reader versions:** bump `LISTING_VERSION` to force one re-crawl; bump `CHANGES_COMPARABLE_SINCE` / `PAGE_DESCRIPTIONS_SINCE` when parsing changes, so updates don't report false changes.
