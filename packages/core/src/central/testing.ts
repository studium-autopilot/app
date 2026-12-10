/**
 * Test support, imported only by tests: the published snapshot of the central data (`packages/demo/data/central-v1`) and a fake
 * network over it. Not part of the package API.
 */
import angebote from "../../../demo/data/central-v1/angebote.json?raw";
import kapitel from "../../../demo/data/central-v1/kapitel.json?raw";
import literatur from "../../../demo/data/central-v1/literatur.json?raw";
import manifest from "../../../demo/data/central-v1/manifest.json?raw";
import quellen from "../../../demo/data/central-v1/quellen.json?raw";
import semester from "../../../demo/data/central-v1/semester.json?raw";
import termine from "../../../demo/data/central-v1/termine.json?raw";
import veranstaltungen from "../../../demo/data/central-v1/veranstaltungen.json?raw";
import type { CentralFetchDeps, HttpBytes } from "./fetch";

/** The snapshot as published, by file name (only the files the app reads; the manifest lists more). */
export const SNAPSHOT: Readonly<Record<string, string>> = {
  "manifest.json": manifest,
  "termine.json": termine,
  "semester.json": semester,
  "veranstaltungen.json": veranstaltungen,
  "kapitel.json": kapitel,
  "angebote.json": angebote,
  "literatur.json": literatur,
  "quellen.json": quellen,
};

interface WebPlatform {
  TextEncoder: new () => { encode(text: string): Uint8Array };
  TextDecoder: new () => { decode(bytes: Uint8Array): string };
  crypto: { subtle: { digest(algorithm: string, data: Uint8Array): Promise<ArrayBuffer> } };
}
const web = globalThis as unknown as WebPlatform;

export function utf8Bytes(text: string): Uint8Array {
  return new web.TextEncoder().encode(text);
}

export function utf8Text(bytes: Uint8Array): string {
  return new web.TextDecoder().decode(bytes);
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = new Uint8Array(await web.crypto.subtle.digest("SHA-256", bytes));
  return [...digest].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** A fake network: `files` by name below `base`; every request is recorded. Unknown files answer 404. */
export function fakeNetwork(files: Readonly<Record<string, string | Uint8Array>>, now = Date.UTC(2026, 10, 9, 8, 0)) {
  const requests: string[] = [];
  const base = "https://studium-autopilot.github.io/ecoba-daten/v1/";
  const deps: CentralFetchDeps = {
    async get(url: string): Promise<HttpBytes> {
      requests.push(url);
      const name = url.startsWith(base) ? url.slice(base.length).replace(/\?.*$/, "") : "";
      const body = files[name];
      if (body === undefined) return { status: 404, bytes: new Uint8Array() };
      return { status: 200, bytes: typeof body === "string" ? utf8Bytes(body) : body };
    },
    sha256: sha256Hex,
    utf8: utf8Text,
    clock: { now: () => now },
  };
  return { deps, requests };
}
