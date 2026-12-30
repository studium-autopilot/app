/**
 * The end-to-end step `cards` (E2E_STEP=cards, between `pair` and `revoke` of `local.e2e.ts`, which says how to run them): the app
 * announces that it takes cards (consent 8) and uploads a sealed pack of invented ones to R2; a further client reads a card in it
 * and changes the deck. The change waits unseen while that connection is new, then opens with K; the app takes it and deletes the
 * pack, and the client reads none any more. Nothing secret is printed.
 */
import { describe, expect, it } from "vitest";
import {
  CARDS_HEADER,
  DECK_DELETES_HEADER,
  DECKS_HEADER,
  openPlanChange,
  PLAN_HEADER,
} from "@studium-autopilot/connector/client";
import { cardPackBytes } from "../../../packages/connector/src/cards/testing";
import { appCaller, BASE, newConnection, platform, readState, STEP } from "./e2eClient";

const ANNOUNCED = { [DECKS_HEADER]: "1", [PLAN_HEADER]: "1", [DECK_DELETES_HEADER]: "1", [CARDS_HEADER]: "1" };

describe.runIf(STEP === "cards")("cards", () => {
  it("takes the app's card pack, lets a client read and change cards, and forgets them on DELETE", async () => {
    const state = readState();
    const linkId = state.credential.split(".")[0] ?? "";
    const key = new Uint8Array(Buffer.from(state.key, "base64url"));
    const app = appCaller(state, ANNOUNCED);
    const { grant, mcp, tools } = await newConnection(state);
    const call = async (name: string, args: Record<string, unknown>) => {
      const result = (await mcp("tools/call", { name, arguments: args })) as {
        structuredContent?: Record<string, unknown>;
        content: { text: string }[];
      };
      return result.structuredContent ?? (JSON.parse(result.content[0]?.text ?? "{}") as Record<string, unknown>);
    };
    const changes = async () =>
      ((await (await app("GET", "/v1/link")).json()) as { plan?: { id: string }[] }).plan ?? [];

    expect(await tools()).not.toContain("flashcards");
    expect(await changes()).toEqual([]);
    expect(await tools()).toEqual(expect.arrayContaining(["flashcards", "update_flashcards"]));

    const pack = await cardPackBytes(undefined, { linkId, key });
    const put = await fetch(`${BASE}/v1/cards`, {
      method: "PUT",
      headers: {
        authorization: `Bearer ${state.credential}`,
        "content-type": "application/octet-stream",
        ...ANNOUNCED,
      },
      body: new Blob([new Uint8Array(pack)]),
    });
    expect(put.status).toBe(200);
    expect(await call("flashcards", { query: "schattenpreis" })).toMatchObject({ cards: [{ note: "k00000b" }] });

    const lost = await call("update_flashcards", { deck: "deck-mathe", cards: "2. Karte :: neu ^k00000c" });
    expect(lost).toMatchObject({ error: { code: "invalid_argument" } });
    const change = { deck: "deck-mathe", cards: "Neue Karte :: jetzt gelernt ^k00000c", delete: "k00000a" };
    expect(await call("update_flashcards", change)).toMatchObject({ status: "queued", rewritten: 1, deleted: 1 });
    expect(await changes()).toEqual([]);
    expect((await app("POST", `/v1/link/grant/${grant}/acknowledge`)).status).toBe(204);
    const [waiting] = await changes();
    const { sealed } = (await (await app("GET", `/v1/plan/${waiting?.id}`)).json()) as { sealed: string };
    const blob = new Uint8Array(Buffer.from(sealed, "base64url"));
    expect(await openPlanChange(platform, key, linkId, waiting?.id ?? "", blob)).toMatchObject({
      kind: "ok",
      change: { cards: { deck: "deck-mathe", remove: ["k00000a"] } },
    });
    console.log(
      `pack of ${pack.length} bytes read, a rewrite that would lose text refused, a change applied by the app`,
    );
    expect((await app("DELETE", `/v1/plan/${waiting?.id}`)).status).toBe(204);
    expect((await app("DELETE", "/v1/cards")).status).toBe(204);
    expect(await call("flashcards", {})).toMatchObject({ error: { code: "not_available" } });
    expect((await app("DELETE", `/v1/link/grant/${grant}`)).status).toBe(204);
  });
});
