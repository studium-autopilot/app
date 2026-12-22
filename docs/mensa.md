# Mensa (`packages/uni/src/mensa`, `services/mensa.ts`)

Today's and the coming days' meals of Tübingen's canteens with student prices and their marks. The page is
`screens/campus/MensaScreen`.

## Source
The Studierendenwerk Tübingen-Hohenheim's own feed, the one its pages load. Not OpenMensa: it lists the same canteens, but
through a third party's scraper, one request per day, and it once showed meals for Prinz Karl while the Studierendenwerk said it
was closed.

The feed is undocumented, so the reader is lenient per entry and strict about the frame. Skipped entries are counted on the
page, never dropped silently.

## Fetch
**When:** only while the Mensa page is open, never in a refresh or in the background: the app contacts the Studierendenwerk
only for a student who looks. The connector's Worker reads the same feed with the same reader for AI clients, under stricter
limits (`docs/connector.md` › Public data).

## Allergens
The Studierendenwerk marks the 14 allergens by code and says that the binding marks are the ones at the counter, updated
daily; the page says so under the plan. The app never guesses a mark the feed doesn't carry.

## Opening hours
Bundled per canteen, not fetched: the overview is HTML, the plan's feed carries none, and a second request on every visit isn't
worth hours that change a few times a year.
