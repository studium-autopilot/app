import { describe, expect, it } from "vitest";
import { isAgentDeckId, parseDeckIds } from "./deckIds";

describe("deck ids as an assistant writes them", () => {
  it("reads the app's ids, each once, and refuses a deck's name", () => {
    expect(parseDeckIds("deck-a1b2, demo-deck-s100 deck-a1b2")).toEqual({
      kind: "ok",
      ids: ["deck-a1b2", "demo-deck-s100"],
    });
    expect(parseDeckIds(" , ")).toEqual({ kind: "ok", ids: [] });
    expect(parseDeckIds("deck-a1 Statistik")).toEqual({ kind: "invalid", token: "Statistik" });
    expect([isAgentDeckId("-deck"), isAgentDeckId("a".repeat(65)), isAgentDeckId(7)]).toEqual([false, false, false]);
  });
});
