# Notion runbook (`packages/notion`, `apps/connector/src/notion`)

What Philip needs to switch the Notion link on, watch it and take it back. The design is in the code and its tests.

## What the student gets
Three parts, each a private database of its own at the top of their Notion: **Unterlagen** (every ILIAS file the app downloaded, one page each with the file in it), **Kalender** and **Aufgaben**. Only Unterlagen is on from the start (Philip, 29.12.: all ILIAS documents in Notion "without being forced to use anything else from me"). There is no common page and no relation between the parts, so students can move, rename, link and regroup each one inside what they already built; a view is made once and never touched again.

## Which plan
The design assumes Notion's Education Plan (Philip, 29.12.), free for every student: 5 GB per file and 10 GB in all. It isn't automatic: the student claims it once in Notion on a computer, with the university address as the account's main one, and confirms it every year. Without it Notion takes 5 MB per file and 512 MB in all. Then the larger files are links, the settings say how many and lead to Notion's page on the plan, and the first sync after the switch sends them. Nothing mentions plans to a student whose files all fit.

## Promises
- Nothing goes to Notion before the student agreed on that device, and then only the parts they switched on, straight from the device to `https://api.notion.com`. Never grades, mail, cards, the study plan, notes written in the app, the student's own files or the uni login.
- An ILIAS file goes as it lies on the device, with the student's annotations. One that Notion doesn't take still gets its page, with the reason and the link to ILIAS, so nothing is missing silently; a version it refused isn't sent again, the next one is. The app sends what it downloads by itself, up to 50 MB.
- A new version replaces the file on its page; the notes there stay. A file that disappears from ILIAS stays in Notion.
- A database deleted in Notion switches off that part alone, and only the student's switch makes it again.
- What the student wrote or changed in Notion stays: a page with content or with a value in a column they added is never deleted, a title they changed is never set back, a page they deleted is not made again.
- The link belongs to the uni login: signing out or in with another account ends it, so one account's documents never go into another's Notion. Connected again, the same databases go on: what changed in the app meanwhile counts, and a page the student deleted before stays deleted.
- On mobile data files over 10 MB wait for a Wi-Fi, and all of them while the student saves data, as with the downloads (`services/dataUse.ts`); the settings say how many.
- Our server only adds the client secret Notion's sign-in asks for (no app can keep one). It stores nothing and logs only the endpoint and a status.
- Raise `NOTION_CONSENT_VERSION` with anything more that goes to Notion, and change the consent's words and the privacy policy with it.

## Switching it on (Philip)
Until step 3 the browser says "Notion ist gerade nicht verfügbar" when a student connects: release the app after it.
1. In Notion's developer portal (`https://app.notion.com/developers/connections`) create a **public** connection: name "Studium Autopilot", sign-in by OAuth, installation scope **Any workspace** (it can't be changed later), redirect `https://mcp.studium-autopilot.de/notion/callback`, capabilities read, update and insert content, no user information, no comments. Notion's documentation says it works without their review; only a Marketplace listing needs one.
2. Privacy policy: Notion Labs, Inc. (USA) as a recipient, on the student's consent, with the ILIAS documents and the student's annotations in them named.
3. `cd apps/connector`, then `npx wrangler secret put NOTION_CLIENT_ID --env=""` and `npx wrangler secret put NOTION_CLIENT_SECRET --env=""` (on stdin, never as an argument), and deploy as in `docs/connector.md` › Deploy.
4. `curl -s -o /dev/null -w "%{http_code}" "https://mcp.studium-autopilot.de/notion/connect?c=$(printf 'x%.0s' {1..43})"` answers 302 (503: a secret is missing).
5. Connect once with a real account before the release, on an iPhone and an Android device: the way back from the browser, connecting a second device (it must find the databases, not make others), connecting again after "Verbindung trennen", and a sync after moving a database into another page (a personal access token sees everything, so it can't show whether the connection keeps its access).

## Checking the sync against the real Notion
The tests run against a stand-in. After a change to what goes to Notion, or to the version of its API, run the same sync against the real one, with a token instead of the sign-in:
1. Make a personal access token at `https://www.notion.so/developers/tokens` (7 days, "Notion API" only) in a workspace of your own that isn't connected to the app, and save it as the only line of a file outside the repo. It opens the whole workspace: never paste it into a command, a chat or a commit.
2. `NOTION_TOKEN_FILE=<that file> pnpm exec vitest run apps/mobile/src/services/notion/live.test.ts`. It sends the demo's semester (about 350 rows and 50 files), syncs again, connects a second device and puts the three databases it made into Notion's trash. In a workspace that already has the app's databases it stops before it writes. It takes about 4 minutes, most of it Notion's rate limit.
3. It passes when nothing is written the second time and the second device finds the same three databases. A failed run prints each sync with its time, writes and problem.
4. Delete the token on the page of step 1, and the file. A run that was killed leaves "Unterlagen", "Kalender" and "Aufgaben" at the top of the workspace: move them to the trash by hand.

## Taking it back
`npx wrangler secret delete NOTION_CLIENT_SECRET --env=""`: nobody can connect, and linked devices stop when their access runs out. The databases stay in the students' Notion. A new secret from the portal needs only step 3's second command; linked devices go on.

## When it fails
- **"Notion nimmt nichts Neues an":** the workspace is full (Which plan) or the student may not write there.
- **Many "Notion lässt die App nicht mehr zu":** the connection was changed or suspended in the portal.
- **"Notion ist gerade nicht verfügbar" in the browser when connecting, and "Notion nicht erreichbar" on linked devices once their access runs out:** a secret is missing or Notion refuses it (the Worker answers 503). Set it again as in Switching it on, step 3.
- **Notion changes its API:** the version is pinned (`NOTION_VERSION`). Raise it with the stand-in (`packages/notion/src/testing`) and repeat step 5.
