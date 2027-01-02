/**
 * What `dist-store.mjs` checks in the Store package it built, unpacked (docs/desktop.md), as plain
 * functions for it and its tests. Each returns the problems as sentences, none when the package is as `store.mjs` describes it.
 */
import { createHash } from "node:crypto";
import { matchesGlob } from "node:path";
import { APPLICATION_ID, MIN_VERSION, STORE_DESCRIPTION, storeVersion } from "./store.mjs";
import { COM_SERVERS, HELPERS, PACKAGE_EXTENSIONS, ROOT_FILES, extensionsXml } from "./storeExtensions.mjs";

/** The attributes of the manifest's first `<tag …>`, by name; null when there is none. */
function attributes(xml, tag) {
  const element = new RegExp(`<${tag}\\s([^>]*?)/?>`, "s").exec(xml);
  if (!element) return null;
  return Object.fromEntries([...element[1].matchAll(/([\w:]+)="([^"]*)"/g)].map(([, name, value]) => [name, value]));
}

const text = (xml, tag) => new RegExp(`<${tag}>([^<]*)</${tag}>`).exec(xml)?.[1];
const unescape = (value) =>
  value
    ?.replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");

/** The images the manifest names, as package paths with forward slashes (`assets/StoreLogo.png`). */
export function manifestImages(xml) {
  return [
    ...xml.matchAll(
      /\b(?:Logo|Square150x150Logo|Square44x44Logo|Wide310x150Logo|Square71x71Logo|Square310x310Logo|BadgeLogo|Image)="([^"]+\.png)"/g,
    ),
    ...xml.matchAll(/<Logo>([^<]+)<\/Logo>/g),
  ]
    .map((match) => match[1].replace(/\\/g, "/"))
    .filter((path, i, all) => all.indexOf(path) === i)
    .sort();
}

/** What in `AppxManifest.xml` isn't the package `store.mjs` describes for `identity`, `version` and `backgroundColor`. */
export function manifestProblems(xml, { identity, version, backgroundColor }) {
  const problems = [];
  const expect = (what, actual, wanted) => {
    if (actual !== wanted) problems.push(`${what} ${JSON.stringify(actual)}, not ${JSON.stringify(wanted)}`);
  };
  const id = attributes(xml, "Identity") ?? {};
  expect("Identity Name", id.Name, identity.identityName);
  expect("Identity Publisher", unescape(id.Publisher), identity.publisher);
  expect("Identity Version", id.Version, storeVersion(version));
  expect("Identity ProcessorArchitecture", id.ProcessorArchitecture, "x64");
  expect("DisplayName", unescape(text(xml, "DisplayName")), identity.reservedName);
  expect("Description", unescape(text(xml, "Description")), STORE_DESCRIPTION);
  expect("VisualElements Description", unescape(attributes(xml, "uap:VisualElements")?.Description), STORE_DESCRIPTION);
  expect("PublisherDisplayName", unescape(text(xml, "PublisherDisplayName")), identity.publisherDisplayName);
  const languages = [...xml.matchAll(/<Resource\s+Language="([^"]+)"/g)].map((match) => match[1]);
  expect("Resource languages", languages.join(","), "de-DE");
  const family = attributes(xml, "TargetDeviceFamily") ?? {};
  expect("TargetDeviceFamily", family.Name, "Windows.Desktop");
  expect("MinVersion", family.MinVersion, MIN_VERSION);
  const application = attributes(xml, "Application") ?? {};
  expect("Application Id", application.Id, APPLICATION_ID);
  expect("Application EntryPoint", application.EntryPoint, "Windows.FullTrustApplication");
  expect("Application Executable", application.Executable, "app\\Studium Autopilot.exe");
  expect("BackgroundColor", attributes(xml, "uap:VisualElements")?.BackgroundColor, backgroundColor);
  const flat = (value) => value.replace(/\s+/g, " ").replace(/> </g, "><").trim();
  // Each capability by its `Name`, wherever it stands among the attributes. Our own extensions are left out, and only word for word: a
  // widget's sizes are called capabilities there too.
  const capabilities = [
    ...flat(xml)
      .replace(flat(extensionsXml()), "")
      .matchAll(/<(\w+:)?(?:Capability|DeviceCapability)\b([^>]*)>/g),
  ].map((match) => `${match[1] ?? ""}${/(?:^|\s)Name="([^"]*)"/.exec(match[2])?.[1] ?? ""}`);
  expect("capabilities", capabilities.join(","), "rescap:runFullTrust");
  // In any namespace (`uap:Extensions`, `desktop:Extensions`) and with attributes too: `storeExtensions.mjs`'s and no others (a startup
  // task, another link type, a file type).
  const extensions = [...xml.matchAll(/<(?:\w+:)?Extensions(?:\s[^>]*)?>(.*?)<\/(?:\w+:)?Extensions>/gs)];
  const found = extensions.map((match) => flat(match[1]));
  if (found.join("\n") !== [extensionsXml(), PACKAGE_EXTENSIONS].map(flat).join("\n"))
    problems.push("the manifest's Extensions aren't exactly storeExtensions.mjs's");
  return problems;
}

/** The programs and files `storeExtensions.mjs` names that the package's `app` folder (`files`, by path) lacks. */
export const helperProblems = (files) =>
  [...new Set([...HELPERS.map(({ to }) => to), ...COM_SERVERS.map(({ executable }) => executable)])]
    .filter((file) => !files.includes(file))
    .map((file) => `app\\${file} is missing`);

/** The files `storeExtensions.mjs` puts in the package's root (`files`, by name) that aren't there. */
export const rootProblems = (files) =>
  ROOT_FILES.filter(({ to }) => !files.includes(to)).map(({ to }) => `${to} is missing in the package's root`);

/** A PNG's size from its header. */
export const pngSize = (bytes) => ({ width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) });

/**
 * What is wrong with the package's images: `packed` maps each file under `assets/` to its bytes, `generated` each file
 * `tiles.mjs` drew (by name) to its bytes and `specs` gives their sizes. The package must hold exactly the drawn ones (so no
 * sample image of electron-builder's), each at its size, and every image the manifest names must be there at 100 % scale.
 */
export function assetProblems({ packed, generated, specs, named }) {
  const problems = [];
  const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
  for (const [file, bytes] of packed) {
    const drawn = generated.get(file);
    if (!drawn) problems.push(`assets/${file} isn't one tiles.mjs drew`);
    else if (hash(drawn) !== hash(bytes)) problems.push(`assets/${file} differs from the one tiles.mjs drew`);
    const spec = specs.find((candidate) => candidate.file === file);
    const size = pngSize(bytes);
    if (spec && (size.width !== spec.width || size.height !== spec.height))
      problems.push(`assets/${file} is ${size.width}×${size.height}, not ${spec.width}×${spec.height}`);
  }
  for (const file of generated.keys()) if (!packed.has(file)) problems.push(`assets/${file} is missing`);
  for (const path of named)
    if (!path.startsWith("assets/") || !packed.has(path.slice("assets/".length)))
      problems.push(`the manifest names ${path}, which isn't packed`);
  return problems;
}

/** The files in `app.asar` that its patterns (`installer.mjs`'s `files`) don't take, and the build's files it lacks. */
export function packedFileProblems(files, patterns) {
  const include = patterns.filter((pattern) => !pattern.startsWith("!"));
  const exclude = patterns.filter((pattern) => pattern.startsWith("!")).map((pattern) => pattern.slice(1));
  const taken = (path) =>
    include.some((pattern) => matchesGlob(path, pattern)) && !exclude.some((pattern) => matchesGlob(path, pattern));
  const problems = files
    .filter((path) => !taken(path))
    .map((path) => `app.asar holds ${path}, which the installer doesn't pack`);
  const needed = ["main.cjs", "preload.cjs", "pdfText.cjs", "pdfium.wasm", "web/index.html"];
  for (const path of ["package.json", ...needed.map((name) => `dist/${name}`)])
    if (!files.includes(path)) problems.push(`app.asar lacks ${path}`);
  return problems;
}
