# Mensa (`packages/uni/src/mensa`, `services/mensa.ts`)

- Not OpenMensa: a third party's daily scraper, which once showed a closed canteen open.
- The page says the binding allergen marks are those at the counter; the app never guesses a mark the feed doesn't carry.
- Opening hours are bundled, not fetched: a second request per visit isn't worth hours that change a few times a year.
