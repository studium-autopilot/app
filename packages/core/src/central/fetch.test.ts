import { describe, expect, it } from "vitest";
import { fetchCentralData, type CentralFetchDeps } from "./fetch";
import { fakeNetwork, sha256Hex, utf8Bytes } from "./testing";

const BASE = "https://studium-autopilot.github.io/ecoba-daten/v1/";
const EVENTS = JSON.stringify({
  schema: 1,
  termine: [
    { id: "a", titel: "Klausur X100", datum: "2027-02-08", kategorie: "Prüfung", status: "offiziell", code: "X100" },
  ],
});
const LITERATURE = JSON.stringify({ schema: 1, module: [] });

async function listing(files: Record<string, string>, extra: Record<string, unknown> = {}) {
  const dateien: Record<string, { sha256: string; groesse: number }> = {};
  for (const [name, body] of Object.entries(files)) {
    const bytes = utf8Bytes(body);
    dateien[name] = { sha256: await sha256Hex(bytes), groesse: bytes.length };
  }
  return JSON.stringify({ schema: 1, erstellt: "2026-11-08T18:36:46Z", dateien, pause: false, hinweis: "", ...extra });
}

describe("fetchCentralData", () => {
  it("busts manifest cache by minute, pins files by checksum, and skips unchanged files", async () => {
    const manifest = await listing({ "termine.json": EVENTS, "literatur.json": LITERATURE });
    const sha = JSON.parse(manifest).dateien["termine.json"].sha256 as string;
    const { deps, requests } = fakeNetwork(
      { "manifest.json": `\uFEFF${manifest}`, "termine.json": EVENTS, "literatur.json": LITERATURE },
      3 * 60_000 + 59_000,
    );
    const result = await fetchCentralData(deps, { "termine.json": sha });
    expect(requests).toEqual([
      `${BASE}manifest.json?t=3`,
      `${BASE}literatur.json?v=${(JSON.parse(manifest).dateien["literatur.json"].sha256 as string).slice(0, 8)}`,
    ]);
    expect(result).toMatchObject({
      kind: "ok",
      files: {
        "termine.json": { status: "unchanged", sha256: sha },
        "literatur.json": { status: "updated" },
        "veranstaltungen.json": { status: "absent" },
      },
    });
  });

  it("isolates checksum/size/JSON/HTTP failures per file", async () => {
    const manifest = await listing({ "termine.json": EVENTS, "literatur.json": LITERATURE, "semester.json": "{}" });
    const { deps } = fakeNetwork({
      "manifest.json": manifest,
      "termine.json": EVENTS.replace("X100", "X101"),
      "literatur.json": `${LITERATURE} `,
      "semester.json": "{}",
    });
    const result = await fetchCentralData(deps, {});
    if (result.kind !== "ok") throw new Error(result.kind);
    expect(result.files["termine.json"]).toEqual({ status: "failed", error: { kind: "checksum" } });
    expect(result.files["literatur.json"]).toEqual({
      status: "failed",
      error: { kind: "size", expected: LITERATURE.length, actual: LITERATURE.length + 1 },
    });
    expect(result.files["semester.json"]).toMatchObject({ status: "updated", json: {} });
  });

  it("honours emergency pause and fails closed on bad/offline manifests", async () => {
    const paused = await listing({ "termine.json": EVENTS }, { pause: true, hinweis: "Daten werden geprüft." });
    const { deps, requests } = fakeNetwork({ "manifest.json": paused, "termine.json": EVENTS });
    expect(await fetchCentralData(deps, {})).toMatchObject({
      kind: "paused",
      manifest: { paused: true, notice: "Daten werden geprüft." },
    });
    expect(requests).toHaveLength(1);
    expect(await fetchCentralData(fakeNetwork({ "manifest.json": JSON.stringify({ schema: 2 }) }).deps, {})).toEqual({
      kind: "failed",
      error: { kind: "rejected", reason: "schema-version" },
    });
    const offline: CentralFetchDeps = { ...deps, get: () => Promise.reject(new Error("no route")) };
    expect(await fetchCentralData(offline, {})).toEqual({ kind: "failed", error: { kind: "offline" } });
  });
});
