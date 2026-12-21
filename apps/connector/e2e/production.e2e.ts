/**
 * The end-to-end run against a running Worker: `wrangler dev` on 127.0.0.1:8787 (docs/connector.md › Running it locally), or the
 * deployed one with E2E_BASE=https://mcp.studium-autopilot.de (`scripts/deploy-phase3.sh`). Not part of `npm test`. Five steps, chosen with E2E_STEP:
 *   pair        the app links (as 1.0.0 does, without announcing decks) and uploads the demo snapshot sealed with its key; an AI
 *               client registers (DCR) and signs in with the pairing code through the official SDK's OAuth helper, playing the
 *               browser, and reads back the demo student; the
 *               link's id is printed and its credential goes to E2E_STATE as soon as the link exists, the token once it is
 *               paired (for `claude -p`); with E2E_LEDGER, the id is appended to that file too (the deploy script's ledger of the
 *               e2e's links), whether or not the state file could be written (`linkRecords.ts`).
 *   deck        (between pair and revoke) a second client connects to the link `pair` made as 1.0.0 does, without announcing decks:
 *               it isn't offered send_flashcards, and a call of it is an unknown tool. The app announces (DECKS_HEADER), and the
 *               client sends flashcards: a text with a lost line is refused, one card per line queued (a cloze beside `::` lines,
 *               no blank line); the app sees no deck while that
 *               connection is new, then one that opens with K into the notes sent; a second deck waits, replace=true replaces it,
 *               the app takes it (204, then 404); a deck sent again goes with Trennen.
 *   plan        (between pair and revoke, after deck or without it; `plan.e2e.ts`) a further client isn't offered
 *               update_study_plan until the app announces the plan; then its Lernplan change waits unseen while the connection is
 *               new, opens with K once acknowledged, goes with DELETE (204, then 404), and another goes with Trennen.
 *   revoke      the app disconnects the client, whose next call gets 401; a second client revokes itself before the app saw it and
 *               the app still sees it, ended, until it acknowledges it; the link is deleted; /open/mcp answers dates and mensa.
 *   production  the production Worker: the demo token gets 401, and `mensa` answers the Studierendenwerk's meals or
 *               `not_available`, never a meal of the demo's (no demo code in its bundle). `upstream_unavailable` (the feed didn't
 *               answer the Worker) passes with an `ADVISORY mensa` line, which the deploy script reports and never stops on.
 * Nothing secret is printed: no pairing code, token or credential; those go only to the E2E_STATE file.
 */

import { describe, expect, it } from "vitest";
import { createMensaSource } from "@studium-autopilot/connector";

import { addDays, berlinToday, systemClock, weekday, type IsoDate } from "@studium-autopilot/core";
import { createDemoTransport } from "@studium-autopilot/demo";
import { CANTEENS, createSession } from "@studium-autopilot/uni";

import { BASE, STEP } from "./e2eClient";

async function demoDishes(): Promise<Set<string>> {
  const session = createSession({
    service: "mensa",
    transport: createDemoTransport({ clock: systemClock }),
    throttle: { acquire: async () => () => undefined },
    userAgent: "e2e",
  });
  const source = createMensaSource({ session, clock: systemClock });
  const dishes = new Set<string>();
  for (const canteen of CANTEENS.filter((entry) => !entry.closed)) {
    const plan = await source.plan(canteen.id);
    if (plan.kind !== "ok") continue;
    for (const meal of plan.days.flatMap((day) => day.meals))
      if (!meal.side) dishes.add(`${meal.line} | ${meal.parts.join(", ")}`);
  }
  return dishes;
}

describe.runIf(STEP === "production")("production", () => {
  const post = (path: string, headers: Record<string, string>, body: unknown) =>
    fetch(`${BASE}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", "mcp-protocol-version": "2025-06-18", ...headers },
      body: JSON.stringify(body),
    });

  it("refuses the dev Worker's demo token: the demo student is not in this bundle", async () => {
    const answer = await post("/mcp", { authorization: "Bearer dev" }, { jsonrpc: "2.0", id: 1, method: "tools/list" });
    console.log(`Bearer dev on /mcp: ${answer.status}`);
    expect(answer.status).toBe(401);
  });

  it("reads the Studierendenwerk's canteen, never the demo's", async () => {
    // A weekday, when the demo's every Mensa serves its invented dishes, so a demo answer can't hide behind a closed day.
    let date: IsoDate = berlinToday(systemClock);
    while (weekday(date) > 5) date = addDays(date, 1);
    const demo = await demoDishes();
    expect(demo.size).toBeGreaterThan(0);
    const answer = (await (
      await post(
        "/open/mcp",
        {},
        { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "mensa", arguments: { date } } },
      )
    ).json()) as {
      result: {
        isError?: boolean;
        structuredContent?: { meals: { counter?: string; name?: string }[] };
        content: { text: string }[];
      };
    };
    const text = answer.result.content[0]?.text ?? "";
    console.log(`open mensa on ${date}: ${text.slice(0, 160)}`);
    const meals = answer.result.isError ? [] : (answer.result.structuredContent?.meals ?? []);
    expect(meals.filter((meal) => demo.has(`${meal.counter} | ${meal.name}`))).toEqual([]);
    if (!answer.result.isError) {
      expect(meals.length).toBeGreaterThan(0);
      return;
    }
    expect(text).toMatch(/not_available|upstream_unavailable/);
    expect(text).not.toMatch(/"meals"/);
    // The feed is another site's: it being down at deploy time says nothing about this version, and the version before had no
    // feed at all, so a rollback can't help. Reported, never a stop (`scripts/deploy-phase3.sh`'s header, step 6).
    if (text.includes("upstream_unavailable"))
      console.log("ADVISORY mensa: upstream_unavailable, the Studierendenwerk's feed didn't answer the Worker");
  });
});
