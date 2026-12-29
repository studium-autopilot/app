# Where public text about the app lives

Every place that describes the app or its author to strangers. When a fact changes (programmes, platforms, features, names,
links, contact), go through every row. This file names places only, never what they say: read each one live. A new place gets a
row in the same change; a place that is gone loses its row.

An exact count belongs only in the app's `README.md`, where `scripts/readme-numbers.test.mjs` checks it against the catalogs.
Everywhere else use wording that survives the next programme.

## GitHub

| Place | Fields | Read and change |
|---|---|---|
| Each repo of `studium-autopilot` | description, website, topics, social preview image | `gh repo view`, `gh repo edit`; the image only in the repo's settings |
| Organisation | name, description, website, contact, picture | `gh api orgs/studium-autopilot` (PATCH to change); the picture only in the settings |
| Organisation page | `profile/README.md` (German and English) | repo `studium-autopilot/.github` |
| Philip's account | name, bio, website, location, social links, pinned repos, picture | `gh api user` (PATCH to change); pins and picture only on the website |
| Philip's profile page | `README.md`, its images, the repo's description, website and topics | repo `pdotwalt/pdotwalt` |
| This repo | `README.md`, `CONTRIBUTING.md`, `SECURITY.md`, the first lines of `AGENTS.md`, `description` in the `package.json` files, `docs/images/` | pull request |
| `ecoba-daten` | `README.md`, `FORMAT.md` | only in the templates on oracle, `~/uni-abgleich/daten-export/`: every export overwrites an edit made on GitHub |
| `ecoba` (the predecessor) | `README.md`, release notes | archived: unarchive, change, archive again |

Images carry text too: the README images here, on the profile page and on the website are separate copies.

## Website

Repo `studium-autopilot/studium-autopilot.github.io`; a push publishes it.

| Place | Fields |
|---|---|
| `_config.yml` | title and description, which search engines and link previews show |
| `_layouts/default.html` | meta tags, navigation, footer |
| `index.md`, `hilfe.md`, `README.md`, `assets/` | start page, help, the repo's own README, images |
| `datenschutz.md` | the privacy policy: generated, never edited by hand (`AGENTS.md` › Needs Philip, or never) |

## Stores

Every change needs Philip's OK. Apple takes most listing changes only together with a new version.

| Place | Fields | Read and change |
|---|---|---|
| App Store, app | name, subtitle, privacy policy link, categories, age rating | `node scripts/asc.mjs GET v1/apps/6833452900/appInfos?include=appInfoLocalizations` |
| App Store, version | description, promotional text (also without a new version), keywords, what's new, support and marketing link, copyright | `v1/apps/6833452900/appStoreVersions`, then each one's `appStoreVersionLocalizations` |
| App Store, review | contact, notes, demo login | a version's `appStoreReviewDetail` |
| App Store, images | the captions in the screenshots | `scripts/store-content.mjs`, `scripts/store-shots.mjs` |
| App Store, privacy | the data types on the privacy label | App Store Connect's website only |
| TestFlight | description per language, feedback address, links | `v1/apps/6833452900/betaAppLocalizations` |
| TestFlight, build and review | what to test; contact and notes | a build's `betaBuildLocalizations`; the app's `betaAppReviewDetail` |
| Microsoft Store | description, short description, what's new, features, search terms, screenshots and captions, copyright, developer, links, category, notes for certification, age rating | Partner Center only; the drafts to paste are in `apps/desktop/store/` |
| Google Play | name, short and full description, release notes, images, contact, links, category, data safety, content rating | Play Console only |

## In the app and its services

| Place | Fields |
|---|---|
| `apps/mobile/app.config.ts` | app name, widget names and descriptions, permission texts |
| `apps/mobile/src/screens/` | first start, Einstellungen, consent sheets: search for the fact |
| `apps/desktop/package.json`, `apps/desktop/scripts/` | the Windows app's name, publisher and package description |
| `packages/connector/src/text.ts`, `packages/connector/src/text/toolText.ts`, `packages/connector/src/cards/cardText.ts` | what AI assistants read about the connector and its tools, on the student's and the public endpoint |
| `apps/connector/src/pageFrame.ts` and the pages that use it | the pages shown when an assistant is linked |
| `selfhost/README.md`, `selfhost/mcp/` | setup guide and texts of the student's own server |

## Search engines

They show an old copy until they read a page again. For a page we don't own, such as one on github.com, Philip can ask Google to
drop the outdated text once the page itself is right: <https://search.google.com/search-console/remove-outdated-content>
