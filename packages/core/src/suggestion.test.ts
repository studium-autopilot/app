import { describe, expect, it } from "vitest";
import { sendSuggestion, SUGGESTION_URL, suggestionBody, type PostJson } from "./suggestion";

const body = (result: ReturnType<typeof suggestionBody>) => (result.kind === "ok" ? JSON.parse(result.json) : result);

describe("suggestionBody", () => {
  it("sends a missing source with the receiver's field names", () => {
    expect(
      body(suggestionBody({ kind: "source", group: "BFS Society", channel: "other", where: " bfs.example \n", appVersion: "0.2.0" })),
    ).toEqual({ art: "quelle", gruppe: "BFS Society", kanal: "andere", angabe: "bfs.example", app: "0.2.0" });
  });

  it("sends a missing feature and a missing programme with only their own fields", () => {
    expect(body(suggestionBody({ kind: "feature", text: "Noten aus Alma", programme: "M.Sc. Economics", where: "x" }))).toEqual({
      art: "funktion",
      text: "Noten aus Alma",
      studiengang: "M.Sc. Economics",
    });
    expect(body(suggestionBody({ kind: "programme", text: "Ab WS 2027/28", programme: "M.Sc. Finance", channel: "web" }))).toEqual({
      art: "studiengang",
      studiengang: "M.Sc. Finance",
      text: "Ab WS 2027/28",
    });
  });

  // Philip, 16.11.: "studiengang" held the student's own programme and the missing one stood in the text. For this kind the field
  // is the missing programme, as the receiver reads it (required there; the text optional).
  it("sends a missing programme as the programme field, the note optional", () => {
    expect(body(suggestionBody({ kind: "programme", programme: "M.Sc. Finance" }))).toEqual({ art: "studiengang", studiengang: "M.Sc. Finance" });
    expect(suggestionBody({ kind: "programme", text: "M.Sc. Finance" })).toEqual({ kind: "invalid", field: "programme", problem: "missing" });
  });

  it("names the first field still missing, also when it holds only invisible characters", () => {
    expect(suggestionBody({ kind: "source", where: "x" })).toEqual({ kind: "invalid", field: "channel", problem: "missing" });
    expect(suggestionBody({ kind: "feature", text: "​ ‮" })).toEqual({ kind: "invalid", field: "text", problem: "missing" });
    expect(suggestionBody({ kind: "programme", text: "Regeln" })).toEqual({ kind: "invalid", field: "programme", problem: "missing" });
  });

  it("flags a field over the receiver's limit instead of cutting the student's text", () => {
    expect(suggestionBody({ kind: "feature", text: "x".repeat(501) })).toEqual({ kind: "invalid", field: "text", problem: "tooLong" });
    expect(suggestionBody({ kind: "feature", text: "x".repeat(500) }).kind).toBe("ok");
  });

  it("folds line breaks and drops empty optional fields", () => {
    expect(body(suggestionBody({ kind: "feature", text: "Erste Zeile\nzweite", programme: "  " }))).toEqual({
      art: "funktion",
      text: "Erste Zeile zweite",
    });
  });
});

describe("sendSuggestion", () => {
  const answering = (status: number) => {
    const sent: { url: string; json: string }[] = [];
    const post: PostJson = async (url, json) => {
      sent.push({ url, json });
      return status;
    };
    return { post, sent };
  };

  it("posts the body to the receiver and reads 201 as sent", async () => {
    const { post, sent } = answering(201);
    expect(await sendSuggestion(post, { kind: "feature", text: "Noten aus Alma" })).toEqual({ kind: "sent" });
    expect(sent).toEqual([{ url: SUGGESTION_URL, json: JSON.stringify({ art: "funktion", text: "Noten aus Alma" }) }]);
  });

  it("sends nothing while a field is missing", async () => {
    const { post, sent } = answering(201);
    expect(await sendSuggestion(post, { kind: "programme" })).toEqual({ kind: "invalid", field: "programme", problem: "missing" });
    expect(sent).toEqual([]);
  });

  it("tells a network error, the rate limit and a refusal apart", async () => {
    const offline: PostJson = () => Promise.reject(new Error("no route"));
    expect(await sendSuggestion(offline, { kind: "feature", text: "x" })).toEqual({ kind: "offline" });
    expect(await sendSuggestion(answering(429).post, { kind: "feature", text: "x" })).toEqual({ kind: "tooMany" });
    expect(await sendSuggestion(answering(503).post, { kind: "feature", text: "x" })).toEqual({ kind: "failed", status: 503 });
  });
});
