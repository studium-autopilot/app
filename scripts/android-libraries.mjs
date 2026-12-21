#!/usr/bin/env node
// Writes apps/mobile/assets/licenses.android.json: the Maven libraries the Android release ships, each with its licence text and
// notices, for Android's Einstellungen › Lizenzen beside licenses.json (scripts/licenses.mjs: the npm packages, pods and fonts).
//
//   node scripts/android-libraries.mjs <android-libraries.json>
//
// Its input is the report scripts/android-libraries.gradle writes during `scripts/release.sh build --platform android`, whose check
// names it when the list no longer matches what ships. Listed are the modules shippedModules (scripts/android-release.mjs) counts.
//
// Licence: the first `<licenses>` of the module's POM and its parents', by LICENCE_NAMES. Text: the artifact's own licence file;
// else one of an artifact from the same source repository under the same licence; else, for Apache-2.0, any artifact's; else the
// repository's LICENSE on GitHub. Each text must hold its licence's phrase (licenses.mjs PHRASES), so a line that only names the
// licence is refused. Google's SDK licence needs no copy in the app: its name and address stand in. Notices follow the text:
// every NOTICE file and Google's third_party_licenses.txt in the artifact, and for Apache-2.0 the NOTICE of its GitHub
// repository (section 4(d)), which the Kotlin libraries keep there and not in the artifact.
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { inflateRawSync } from "node:zlib";
import { shippedModules, zipEntries } from "./android-release.mjs";
import { fetchFirst, githubRepo, normalise, PHRASES } from "./licenses.mjs";

const OUT = new URL("../apps/mobile/assets/licenses.android.json", import.meta.url);

/** The licence names POMs give, lower case, by the id the list shows. A name not here fails the script: add it. */
const LICENCE_NAMES = {
  "Apache-2.0": [
    "apache 2.0",
    "apache-2",
    "apache-2.0",
    "apache license, version 2.0",
    "the apache license, version 2.0",
    "the apache software license, version 2.0",
  ],
  MIT: ["mit", "mit license", "the mit license"],
  "BSD-3-Clause": ["bsd-3-clause", "bsd license"],
  "Android SDK License": ["android software development kit license"],
};

/** Licences the app needn't reproduce: the list shows their name and address. */
const NAMED_ONLY = ["Android SDK License"];

/** A repository's licence file, tried in this order at the module's version tag, then its default branch. */
const LICENCE_FILES = ["LICENSE", "LICENSE.txt", "LICENSE.md"];

/** Where a repository keeps its NOTICE, tried in this order at its default branch. */
const NOTICE_PATHS = ["NOTICE", "NOTICE.txt", "NOTICE.md", "license/NOTICE.txt"];

/** The licence of a module from its POMs (its own first, then its parents'): `{ id, name, url }`. */
export function licenceOf(module, poms) {
  for (const pom of poms) {
    const found = [...pom.matchAll(/<license>([\s\S]*?)<\/license>/g)].map(([, block]) => ({
      name: /<name>\s*([\s\S]*?)\s*<\/name>/.exec(block)?.[1] ?? "",
      url: /<url>\s*([\s\S]*?)\s*<\/url>/.exec(block)?.[1] ?? "",
    }));
    if (found.length === 0) continue;
    const ids = [
      ...new Set(
        found.map(({ name }) =>
          Object.keys(LICENCE_NAMES).find((id) => LICENCE_NAMES[id].includes(name.toLowerCase())),
        ),
      ),
    ];
    if (ids.includes(undefined))
      throw new Error(`${module}: licence "${found.map((f) => f.name).join('", "')}" isn't in LICENCE_NAMES: add it`);
    if (ids.length > 1)
      throw new Error(`${module}: its POM names several licences (${ids.join(", ")}), which this script doesn't read`);
    return { id: ids[0], ...found[0] };
  }
  throw new Error(`${module}: no licence in its POM or its parents'`);
}

/** Licences whose terms bind the copyright notice to the text: a text of theirs without a copyright line is incomplete. */
const HOLDER_NAMED = ["MIT", "BSD-3-Clause"];

/**
 * Where an artifact's code comes from when its POM names another project: Google's repackaged protobuf, whose jar's licence
 * file leaves out protobuf's copyright line.
 */
const SOURCES = {
  "androidx.datastore:datastore-preferences-external-protobuf": "protocolbuffers/protobuf",
  "androidx.glance:glance-appwidget-external-protobuf": "protocolbuffers/protobuf",
};

/**
 * Whether a text is licence `id`'s whole text, with the copyright line MIT's and BSD's carry; a licence without a phrase in
 * PHRASES can't be checked and fails.
 */
export function isTextOf(id, text) {
  if (!PHRASES[id]) throw new Error(`no phrase to recognise ${id}'s text: add one to PHRASES in scripts/licenses.mjs`);
  return PHRASES[id].test(text) && (!HOLDER_NAMED.includes(id) || /copyright\s+(\(c\)|©|\d)/i.test(text));
}

/**
 * The licence files (`licences`) and notices at the top of an artifact (jar or aar), each `{ path, text }`, empty ones left out.
 * Notices are NOTICE files and Google's third_party_licenses.txt, one notice per part its third_party_licenses.json names
 * (`path` "third_party_licenses.txt: <part>"), so a part several artifacts bundle is stored once.
 */
export function artifactTexts(zip) {
  const entries = new Map(zipEntries(zip).map((entry) => [entry.name, entry]));
  const bytes = (entry) => (entry.method === 0 ? entry.data() : inflateRawSync(entry.data()));
  const pick = (pattern) => [...entries.values()].filter((entry) => pattern.test(entry.name));
  const texts = (list) => list.map((entry) => ({ path: entry.name, text: normalise(bytes(entry).toString("utf8")) }));
  const licences = texts(pick(/(^|\/)(licen[cs]e|copying)(\.(txt|md))?$/i));
  const notices = texts(pick(/(^|\/)notice(\.(txt|md))?$/i));
  const google = entries.get("third_party_licenses.txt");
  if (google) {
    const txt = bytes(google);
    const parts = Object.entries(JSON.parse(bytes(entries.get("third_party_licenses.json")).toString("utf8")));
    for (const [part, { start, length }] of parts) {
      notices.push({
        path: `third_party_licenses.txt: ${part}`,
        text: normalise(txt.subarray(start, start + length).toString("utf8")),
      });
    }
  }
  const kept = (list) => list.filter((file) => file.text !== "");
  return { licences: kept(licences), notices: kept(notices) };
}

/**
 * A row's parts, as the list stores them: the licence text, then per notice text its heading (the paths that hold it) and the
 * text itself, each notice text once.
 */
export function rowParts(licence, notices) {
  const byText = new Map();
  for (const { path, text } of notices) byText.set(text, [...(byText.get(text) ?? []), path]);
  const heading = (paths) => paths.join(", ").replace(/, third_party_licenses\.txt: /g, ", ");
  return [normalise(licence), ...[...byText].flatMap(([text, paths]) => [heading(paths), text])];
}

/** The source repository the POMs name (`<scm><url>`), as given, or null. */
function sourceOf(poms) {
  return poms.map((pom) => /<scm>[\s\S]*?<url>\s*([\s\S]*?)\s*<\/url>/.exec(pom)?.[1]).find(Boolean) ?? null;
}

const cache = new Map();
/** fetchFirst, each path list asked once per run. */
function fetchOnce(...paths) {
  const key = paths.join(" ");
  if (!cache.has(key)) cache.set(key, fetchFirst(...paths));
  return cache.get(key);
}

async function main(reportPath) {
  const report = JSON.parse(readFileSync(reportPath, "utf8"));
  const shipped = shippedModules(report);
  const modules = report
    .filter((module) => shipped.get(`${module.group}:${module.name}`) === module.version)
    .map((module) => {
      const name = `${module.group}:${module.name}`;
      const poms = module.poms.map((pom) => readFileSync(pom, "utf8"));
      // An AAR and its classes.jar (Gradle's copy) can hold the same file.
      const found = module.files.map((file) => artifactTexts(readFileSync(file)));
      const once = (list) => [...new Map(list.map((file) => [`${file.path} ${file.text}`, file])).values()];
      const licences = once(found.flatMap((texts) => texts.licences));
      const notices = once(found.flatMap((texts) => texts.notices));
      return {
        name,
        version: module.version,
        licence: licenceOf(name, poms),
        source: sourceOf(poms),
        licences,
        notices,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "en"));
  // Before any download: a text on disk from an artifact of the same repository and licence, and Apache-2.0's from any.
  const own = (module) => module.licences.find((file) => isTextOf(module.licence.id, file.text))?.text;
  const bySource = new Map();
  for (const module of modules) {
    const text = !NAMED_ONLY.includes(module.licence.id) && own(module);
    if (text && !bySource.has(`${module.source} ${module.licence.id}`))
      bySource.set(`${module.source} ${module.licence.id}`, text);
  }
  const apache = modules.map((module) => module.licence.id === "Apache-2.0" && own(module)).find(Boolean);

  const rows = [];
  for (const module of modules) {
    const { id, name, url } = module.licence;
    const repo = SOURCES[module.name] ?? githubRepo(module.source);
    let text;
    if (NAMED_ONLY.includes(id)) text = `${name}\n${url}`;
    else {
      text = own(module) ?? bySource.get(`${module.source} ${id}`) ?? (id === "Apache-2.0" ? apache : undefined);
      const refs = [`v${module.version}`, module.version, "HEAD"];
      text ??=
        repo && (await fetchOnce(...refs.flatMap((ref) => LICENCE_FILES.map((file) => `${repo}/${ref}/${file}`))));
      if (!text || !isTextOf(id, text))
        throw new Error(
          `${module.name} ${module.version}: no ${id} text in the artifact, its siblings or ${repo ?? "a GitHub repository"}`,
        );
    }
    const notices = [...module.notices];
    if (id === "Apache-2.0" && repo) {
      const notice = await fetchOnce(...NOTICE_PATHS.map((path) => `${repo}/HEAD/${path}`));
      if (notice) notices.push({ path: `github.com/${repo}: NOTICE`, text: normalise(notice) });
    }
    rows.push({ name: module.name, version: module.version, license: id, parts: rowParts(text, notices) });
  }

  // Equal texts stored once; a row's `text` numbers its parts (licenceText in the app joins them).
  const texts = [];
  const indexOf = (text) => (texts.includes(text) ? texts.indexOf(text) : texts.push(text) - 1);
  const packages = rows.map(({ parts, ...row }) => ({ ...row, text: parts.map(indexOf) }));
  const lines = (items) => items.map((item) => `  ${JSON.stringify(item)}`).join(",\n");
  writeFileSync(OUT, `{\n "packages": [\n${lines(packages)}\n ],\n "texts": [\n${lines(texts)}\n ]\n}\n`);
  console.log(`${OUT.pathname}: ${packages.length} Maven libraries, ${texts.length} distinct texts`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.length !== 3) {
    console.error("usage: node scripts/android-libraries.mjs <android-libraries.json>");
    process.exit(2);
  }
  await main(process.argv[2]);
}
