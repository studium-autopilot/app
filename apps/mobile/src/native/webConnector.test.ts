/**
 * The web harness's stand-in connector answers as the server does where the app's flows depend on it: a deck is listed only to an
 * app that announces decks (`DECKS_HEADER`) on that call, and answers without it carry no `decks`, as 1.0.0's do.
 */
import { describe, expect, it } from "vitest";
import { base64url, DECKS_HEADER } from "@studium-autopilot/connector/client";
import type { Clock } from "@studium-autopilot/core";
import { connector, NOON } from "../state/testing/connectorStore";
import { CONNECTOR_ORIGIN } from "../services/connector/deps";
import { WEB_DECK_ID } from "./webConnector";

const clock: Clock = { now: () => NOON };

describe("the stand-in connector", () => {
  it("lists and serves its deck only while the app announces decks, as the server follows each call", async () => {
    const { deps } = connector(clock, "deck");
    const call = async (method: "GET" | "POST", path: string, headers: Record<string, string>, body?: string) => {
      const answer = await deps.http({ method, url: `${CONNECTOR_ORIGIN}${path}`, headers, ...(body !== undefined ? { body } : {}) });
      const read = JSON.parse(answer?.body ?? "null") as Record<string, unknown>;
      return { ...read, status: answer?.status } as Record<string, unknown>;
    };
    const made = await call("POST", "/v1/link", {}, JSON.stringify({ key: base64url(new Uint8Array(32)) }));
    const authorization = `Bearer ${made.link_id as string}.secret`;
    expect(await call("GET", "/v1/link", { authorization })).not.toHaveProperty("decks");
    expect((await call("GET", `/v1/deck/${WEB_DECK_ID}`, { authorization })).status).toBe(404);
    expect((await call("GET", "/v1/link", { authorization, [DECKS_HEADER]: "1" })).decks).toHaveLength(1);
    expect(await call("GET", "/v1/link", { authorization })).not.toHaveProperty("decks");
    expect((await call("GET", "/v1/link", { authorization, [DECKS_HEADER]: "1" })).decks).toHaveLength(1);
  });
});
