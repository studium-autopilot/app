# Mensa (`packages/uni/src/mensa`, `services/mensa.ts`)

Today's and the coming days' meals of Tübingen's canteens with student prices and their marks (feature list no. 28). The page
is `screens/campus/MensaScreen` (`docs/screens.md` → Mensa).

## Source
The Studierendenwerk Tübingen-Hohenheim's own feed, the one its pages load:
`https://www.my-stuwe.de/wp-json/mealplans/v1/canteens/<feed>?lang=de`. One request gives a canteen's plan for about three
weeks. The canteens and their feed numbers are `CANTEENS`; a canteen that is closed for now keeps its place, so its plan shows
again once it reopens.

Not OpenMensa: it lists the same canteens, but through a third party's scraper, one request per day, and it once showed meals
for Prinz Karl while the Studierendenwerk said it was closed.

The feed is undocumented, so `readMealPlan` is lenient per entry and strict about the frame: an allergen code it doesn't know is
kept as written; an entry without a date or a name is skipped and counted. A frame it doesn't know (HTML, another structure,
menus none of which it can read) is `unrecognised`, never an empty plan; an empty list is a canteen without a plan.

## Fetch
Through a session of its own (`createSession({ service: "mensa" })`): `www.my-stuwe.de` is its only host, checked on the
request and the final URL; one request at a time, a second apart; the User-Agent names the app; no login, and the cookie jar
keeps the Studierendenwerk's cookies (it sets none) apart from the university's. The site sends the feed with a year's
`max-age`, so iOS's URL cache would serve the first answer for a year: `t` (minutes since 1970) makes each minute a new URL.
Demo mode answers from the demo's Studierendenwerk (`packages/demo/src/mensa.ts`, invented meals).
The connector's Worker reads the same feed with the same reader for AI clients, under stricter limits (`docs/connector.md` ›
Public data).

**When:** only while the Mensa page is open (`loadMensa`): when it comes into view and on a new day, at most every 30 minutes
per canteen unless the student pulls to refresh, never in a refresh or in the background. The app contacts the Studierendenwerk
only for a student who looks.

## Cache, offline, no plan
The device value `mensa` (`apps/mobile/src/data/deviceRepo.ts`, `docs/app-data.md` › Tables) keeps the chosen canteen and each canteen's last plan from that day on. It
survives restarts; entering the demo drops the plans, leaving it resets the value.
- **Offline, busy or unreadable:** the last plan stays and the page says why; without any plan it says so and offers to try
  again, or for a feed it can't read, the Studierendenwerk's page (wording: the status line in `screens/campus/mensaText.ts`, no
  plan in `MensaScreen.tsx`).
- **A day it is closed** by its hours is no day with food, though the feed lists meals (the Cafeteria Wilhelmstraße's feed has
  "Steakhouse Pommes" every Sunday; `openDays`). A canteen without hours (closed for now) keeps every day of its plan.
- Skipped entries are counted on the page, never dropped silently.

## Allergens
The Studierendenwerk marks the 14 allergens by code and says that the binding marks are the ones at the counter, updated
daily; the page says so under the plan. The app never guesses a mark the feed doesn't carry.

## Opening hours
Bundled per canteen (`Canteen.hours`, `meals`, `closed`), from the Studierendenwerk's overview pages (`/oeffnungszeiten/`; the
day each was checked is `hoursSource`, and the page shows it). Warm meals never end after the day's closing, and a day that
closes before they start has none: the Cafeteria Wilhelmstraße's "bis 16:00" is its weekdays', and on Saturday its warm dish is
there while it is open. The Studierendenwerk's page is a tap away for the current hours. They are not fetched: the overview is
HTML, the plan's feed carries none, and a second request on every visit isn't worth hours that change a few times a year.
