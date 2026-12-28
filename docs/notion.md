# Notion runbook (`packages/notion`, `apps/connector/src/notion`)

What Philip needs to switch the Notion link on, watch it and take it back. The design is in the code and its tests.

## Promises
- Nothing goes to Notion before the student agreed on that device. Then only to `https://api.notion.com`, straight from the device: lessons, dates, to-dos and modules with their status. Never grades, documents, mail, cards, the study plan, notes written in the app or the uni login.
- What the student wrote or changed in Notion stays: a page with content is never deleted, a title they changed is never set back, a page they deleted is not made again.
- Our server only adds the client secret Notion's sign-in asks for (no app can keep one). It stores nothing and logs only the endpoint and a status.
- Raise `NOTION_CONSENT_VERSION` with anything more that goes to Notion, and change the consent's words and the privacy policy with it.

## Switching it on (Philip)
Until step 3 the app says "Notion ist gerade nicht verfügbar", so a release may come first.
1. In Notion's developer portal (`https://app.notion.com/developers/connections`) create a **public** connection: name "Studium Autopilot", sign-in by OAuth, installation scope **Any workspace** (it can't be changed later), redirect `https://mcp.studium-autopilot.de/notion/callback`, capabilities read, update and insert content, no user information, no comments. Notion's documentation says it works without their review; only a Marketplace listing needs one.
2. Privacy policy: Notion Labs, Inc. (USA) as a recipient, on the student's consent.
3. `cd apps/connector`, then `npx wrangler secret put NOTION_CLIENT_ID --env=""` and `npx wrangler secret put NOTION_CLIENT_SECRET --env=""` (on stdin, never as an argument), and deploy as in `docs/connector.md` › Deploy.
4. `curl -s -o /dev/null -w "%{http_code}" https://mcp.studium-autopilot.de/v1/notion` answers 204 (503: a secret is missing).
5. Connect once with a real account before the release, on an iPhone and an Android device: the way back from the browser, connecting a second device (it must find the page, not make another) and connecting again after "Verbindung trennen".

## Checking the sync against the real Notion
The tests run against a stand-in. A personal access token (`https://www.notion.so/developers/tokens`, 7 days, "Notion API" only) in place of the OAuth access runs the same sync without the sign-in. A whole demo semester (about 340 rows) takes 1–2 minutes the first time, with a pause or two for Notion's rate limit, and seconds after that.

## Taking it back
`npx wrangler secret delete NOTION_CLIENT_SECRET --env=""`: nobody can connect, and linked devices stop when their access runs out. The pages stay in the students' Notion. A new secret from the portal needs only step 3's second command; linked devices go on.

## When it fails
- **Many "Notion lässt die App nicht mehr zu":** the connection was changed or suspended in the portal, or the secret is wrong.
- **Notion changes its API:** the version is pinned (`NOTION_VERSION`). Raise it with the stand-in (`packages/notion/src/testing`) and repeat step 5.
