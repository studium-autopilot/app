/**
 * Test support, imported only by tests: invented documents, a pack built from them as the app builds it, the pack as a store holds
 * it in memory, and the text access a token of such a link gets. Not part of the API.
 */
import { nodePlatform, TEST_KEY, TEST_LINK } from "../testing";
import type { TextLoad } from "../store";
import { buildTextPack, type TextSource } from "./buildTextPack";
import { openTextPack, TEXT_HEAD_BYTES, type StoredText } from "./readTextPack";

/** Invented lecture text; every name and figure made up. */
export const TEXT_SOURCES: TextSource[] = [
  {
    id: "9001",
    module: "S100",
    title: "Kapitel 3: Optimierung",
    path: "S100 Mathematik I/Folien/S100 Kapitel 3.pdf",
    changed: "2026-11-20",
    pages: [
      "Optimierung unter Nebenbedingungen",
      "Die Lagrangefunktion L(x, λ) = f(x) − λ g(x)",
      "Beispiel: Haushaltsoptimum mit Budgetrestriktion",
      "Mehr dazu unter https://example.org/skript?id=1 und [hier](https://example.org/x).",
    ],
  },
  {
    id: "9002",
    module: "B180",
    title: "Übungsblatt 2",
    path: "B180 Übungen/B180 Blatt 2.pdf",
    changed: "2026-11-18",
    pages: ["Aufgabe 1: Varianz und Erwartungswert", "Aufgabe 2: Die Lagrangefunktion braucht man hier nicht"],
  },
  {
    id: "9003",
    module: null,
    title: "Studienordnung",
    path: "Allgemein/Studienordnung.pdf",
    changed: null,
    pages: ["Prüfungsordnung § 4 Wiederholung"],
  },
];

/** Pages of invented words, so a document spans several parts. */
export function longPages(count: number, words = 400, seed = 1): string[] {
  let state = seed;
  const next = () => (state = (state * 16807) % 2147483647);
  return Array.from({ length: count }, () => Array.from({ length: words }, () => `wort${next() % 3000}`).join(" "));
}

export async function packBytes(
  sources: readonly TextSource[] = TEXT_SOURCES,
  linkId = TEST_LINK,
  key: Uint8Array = TEST_KEY,
): Promise<Uint8Array> {
  const built = await buildTextPack(nodePlatform(), key, linkId, sources, { built: Date.UTC(2026, 10, 16, 12) });
  if (!built) throw new Error("no pack");
  return built.bytes;
}

/** The pack as a store holds it; `replaced` reads as R2 does once the object changed between two reads. */
export function storedText(bytes: Uint8Array, options: { replaced?: boolean; uploaded?: number } = {}): StoredText {
  return {
    size: bytes.length,
    uploaded: options.uploaded ?? Date.UTC(2026, 10, 16, 12, 5),
    head: bytes.slice(0, TEXT_HEAD_BYTES),
    read: async (at, length) => (options.replaced ? null : bytes.slice(at, at + length)),
  };
}

/** The access's text for a pack of `sources`, opened under the test key, as `textLoader` gives it. */
export async function textLoad(
  sources: readonly TextSource[] = TEXT_SOURCES,
  options: { replaced?: boolean } = {},
): Promise<() => Promise<TextLoad>> {
  const stored = storedText(await packBytes(sources), options);
  return async () => {
    const pack = await openTextPack(nodePlatform(), TEST_KEY, TEST_LINK, stored);
    return pack ? { kind: "ok", pack } : { kind: "unreadable" };
  };
}
