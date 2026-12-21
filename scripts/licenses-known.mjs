// The licence texts the committed apps/mobile/assets/licenses.json already holds, by package and version, for
// scripts/licenses.mjs: a text downloaded once is taken from there again, so a run asks GitHub only for what is new. A text at a
// pinned tag doesn't change, and one taken from a repo's moving HEAD (packages published without a licence file) stays the one
// that was checked, instead of following that branch. With --offline nothing is downloaded at all (Checks).

/** `name@version` → its licence text, from a licenses.json's parsed content; empty for anything else. */
export function knownTexts(list) {
  const known = new Map();
  if (!list || !Array.isArray(list.packages) || !Array.isArray(list.texts)) return known;
  for (const { name, version, text } of list.packages) {
    if (typeof name === "string" && typeof list.texts[text] === "string")
      known.set(`${name}@${version}`, list.texts[text]);
  }
  return known;
}

/** The entry named `name` the list holds, with its text: the Chromium an Electron version was listed with. */
export function knownEntry(list, name) {
  const entry = list?.packages?.find((p) => p.name === name);
  return entry && typeof list.texts?.[entry.text] === "string" ? { ...entry, text: list.texts[entry.text] } : null;
}

/**
 * A text source that prefers `known`: `fetch(...paths)` only for a package it lacks, and with `offline` not at all, naming what
 * is missing and how to add it.
 */
export function textSource(known, { offline, fetch, list }) {
  return async (name, version, ...paths) => {
    const kept = known.get(`${name}@${version}`);
    if (kept !== undefined) return kept;
    if (offline) {
      throw new Error(
        `${name}@${version}: not in ${list} yet, and --offline downloads nothing: run node scripts/licenses.mjs and commit its output`,
      );
    }
    return fetch(...paths);
  };
}
