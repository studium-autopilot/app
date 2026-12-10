import { describe, expect, it } from "vitest";
import { fetchCentralData, type CentralFetchDeps } from "./fetch";
import { fakeNetwork, sha256Hex, utf8Bytes } from "./testing";

const BASE = "https://studium-autopilot.github.io/ecoba-daten/v1/";
const EVENTS = JSON.stringify({
  schema: 1,
  termine: [{ id: "a", titel: "Klausur X100", datum: "2027-02-08", kategorie: "Prüfung", status: "offiziell", code: "X100" }],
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
  it("busts the CDN cache for the manifest by the minute and pins each file to its checksum", async () => {
    const manifest = await listing({ "termine.json": EVENTS });
    const { deps, requests } = fakeNetwork({ "manifest.json": manifest, "termine.json": EVENTS }, 3 * 60_000 + 59_000);
    const result = await fetchCentralData(deps, {});
    const sha = JSON.parse(manifest).dateien["termine.json"].sha256 as string;
    expect(requests).toEqual([`${BASE}manifest.json?t=3`, `${BASE}termine.json?v=${sha.slice(0, 8)}`]);
    expect(result).toMatchObject({ kind: "ok", files: { "termine.json": { status: "updated", sha256: sha } } });
  });

  it("skips files this device already applied and reports unlisted ones as absent", async () => {
    const manifest = await listing({ "termine.json": EVENTS, "literatur.json": LITERATURE });
    const sha = JSON.parse(manifest).dateien["termine.json"].sha256 as string;
    const { deps, requests } = fakeNetwork({ "manifest.json": manifest, "termine.json": EVENTS, "literatur.json": LITERATURE });
    const result = await fetchCentralData(deps, { "termine.json": sha, "literatur.json": "0".repeat(64) });
    expect(requests.map((url) => url.replace(/\?.*$/, ""))).toEqual([`${BASE}manifest.json`, `${BASE}literatur.json`]);
    if (result.kind !== "ok") throw new Error(result.kind);
    expect(result.files["termine.json"]).toEqual({ status: "unchanged", sha256: sha });
    expect(result.files["literatur.json"]).toMatchObject({ status: "updated", json: { schema: 1, module: [] } });
    expect(result.files["veranstaltungen.json"]).toEqual({ status: "absent" });
  });

  it("fails one file on a size or checksum mismatch and still applies the others", async () => {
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
    expect(result.files["literatur.json"]).toEqual({ status: "failed", error: { kind: "size", expected: LITERATURE.length, actual: LITERATURE.length + 1 } });
    expect(result.files["semester.json"]).toMatchObject({ status: "updated", json: {} });
  });

  it("reports a file that isn't JSON; reading what's inside is the reader's job", async () => {
    const broken = "{ nope";
    const wrongSchema = JSON.stringify({ schema: 2, termine: [] });
    const manifest = await listing({ "kapitel.json": broken, "termine.json": wrongSchema });
    const { deps } = fakeNetwork({ "manifest.json": manifest, "kapitel.json": broken, "termine.json": wrongSchema });
    const result = await fetchCentralData(deps, {});
    if (result.kind !== "ok") throw new Error(result.kind);
    expect(result.files["kapitel.json"]).toEqual({ status: "failed", error: { kind: "json" } });
    expect(result.files["termine.json"]).toMatchObject({ status: "updated", json: { schema: 2 } });
  });

  it("network and HTTP errors of a file stay with that file", async () => {
    const manifest = await listing({ "termine.json": EVENTS, "literatur.json": LITERATURE });
    const { deps } = fakeNetwork({ "manifest.json": manifest, "literatur.json": LITERATURE });
    const flaky: CentralFetchDeps = {
      ...deps,
      get: (url) => (url.includes("literatur") ? Promise.reject(new Error("offline")) : deps.get(url)),
    };
    const result = await fetchCentralData(flaky, {});
    if (result.kind !== "ok") throw new Error(result.kind);
    expect(result.files["termine.json"]).toEqual({ status: "failed", error: { kind: "http", status: 404 } });
    expect(result.files["literatur.json"]).toEqual({ status: "failed", error: { kind: "offline" } });
  });

  it("applies nothing while the emergency stop is set, and passes the notice on", async () => {
    const manifest = await listing({ "termine.json": EVENTS }, { pause: true, hinweis: "Daten werden geprüft." });
    const { deps, requests } = fakeNetwork({ "manifest.json": manifest, "termine.json": EVENTS });
    const result = await fetchCentralData(deps, {});
    expect(result).toMatchObject({ kind: "paused", manifest: { paused: true, notice: "Daten werden geprüft." } });
    expect(requests).toHaveLength(1);
  });

  it.each([
    [{}, { kind: "http", status: 404 }],
    [{ "manifest.json": "x".repeat(16_385) }, { kind: "too-large" }],
    [{ "manifest.json": "<html>" }, { kind: "json" }],
    [{ "manifest.json": JSON.stringify({ schema: 2 }) }, { kind: "rejected", reason: "schema-version" }],
  ])("fails as a whole when the manifest is unusable %#", async (files, error) => {
    const { deps } = fakeNetwork(files);
    expect(await fetchCentralData(deps, {})).toEqual({ kind: "failed", error });
  });

  it("is offline when the manifest request throws", async () => {
    const { deps } = fakeNetwork({});
    const offline: CentralFetchDeps = { ...deps, get: () => Promise.reject(new Error("no route")) };
    expect(await fetchCentralData(offline, {})).toEqual({ kind: "failed", error: { kind: "offline" } });
  });

  it("accepts a byte order mark and an upper-case checksum from the native hasher", async () => {
    const manifest = await listing({ "termine.json": EVENTS });
    const { deps } = fakeNetwork({ "manifest.json": `\uFEFF${manifest}`, "termine.json": EVENTS });
    const upper: CentralFetchDeps = { ...deps, sha256: async (bytes) => (await sha256Hex(bytes)).toUpperCase() };
    const result = await fetchCentralData(upper, {});
    expect(result).toMatchObject({ kind: "ok", files: { "termine.json": { status: "updated" } } });
  });
});
