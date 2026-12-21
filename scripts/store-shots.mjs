#!/usr/bin/env node
// The App Store images, in the style of T3 Code's listing (scripts/store-frame.mjs), from simulator shots of the demo:
//
//   MSYS_NO_PATHCONV=1 gh workflow run sim-shots.yml --ref main -f appearance=light -f device='iPhone 18 Pro' \
//     -f routes='heute=/,ki=/ki-assistent,quellen=/quellen,modul=/studium/B180,pruefungen=/pruefungen,studium=/studium'
//   (the same with -f device='iPad Pro 13-inch (M5)'), then gh run download <id> -n sim-shots -D <dir>
//   node scripts/store-shots.mjs --screens <dir> --device iphone|ipad [--out <dir>] [<image id>…]
//
// <dir> holds the light shots as the run names them (iPhone-18-Pro-light-heute.png, …; or heute.png); a shot of another model
// doesn't count, since the measurements fit only that one. A route without its shot
// stops the run. Writes <out>/<id>.png (default artifacts/store/<device>/)
// at the store's size: iPhone 6.9" 1320 × 2868, iPad 13" 2064 × 2752. Uploading them to App Store Connect needs Philip's OK.
//
// MEASURED holds, per device, the row borders (in points) where the lifted cards start and end. They come from the shots and
// change with the screens: after a layout change, open the new shot, read the borders off, and check that no card cuts a row.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { DEVICES, frameFor, page, svg } from "./store-frame.mjs";

const MEASURED = {
  iphone: {
    ki: { chat: { from: 530 } },
    quellen: { from: 204.5, to: 470.5 },
    modul: { piece: { x: 8.5, y: 321, w: 385, h: 261.5 }, coverTop: 273, coverBottom: 582.5 },
    pruefungen: { from: 408.5, to: 590 },
    studium: { piece: { x: 8.5, y: 90.5, w: 385, h: 359.5 }, coverTop: 48, coverBottom: 500 },
  },
  // KI-Assistent and Quellen are form sheets over the dimmed Heute here: our card sits above the sheet, from below the headline
  // to the gap between Heute's semester bar and the sheet, so it cuts neither the sheet nor what is dimmed behind it.
  ipad: {
    ki: { layout: "top", compact: true, chat: { from: -118, to: 345 } },
    quellen: { from: -100, to: 345 },
    modul: { piece: { x: 20, y: 360, w: 992, h: 200 }, coverTop: 312, coverBottom: 560 },
    pruefungen: { from: 350, to: 708.5 },
    studium: { piece: { x: 20, y: 101, w: 992, h: 237 }, coverTop: 85, coverBottom: 345 },
  },
};

const note = (title, body, time) =>
  `<div class="note"><div class="ic">${svg("cap", 64)}</div><div class="tx"><b>${title}</b><br>${body}</div><div class="tm">${time}</div></div>`;
const event = (day, date, title, mark, source) =>
  `<div class="row"><div class="when">${day}<b>${date}</b></div><div class="what"><div class="t">${title}</div><div class="src">${svg(mark, 34)}${source}</div></div></div>`;

/** Each image: its layout and its body, built from the device's frame helpers and measurements. */
const IMAGES = {
  "01-ein-login": [
    "hero",
    (f) => `
    ${f.headline(["ILIAS, Alma,", "Postfach und mehr.", "Ein L{key}gin."], "cobalt", "center")}
    ${f.device("heute")}${f.fade()}
    ${f.foot("Alles, was dein Uni-Login öffnet", [
      ["doc", "ILIAS"],
      ["cal", "Alma"],
      ["mail", "Postfach"],
      ["fork", "Mensa"],
      ["cards", "Lernen"],
    ])}`,
  ],

  "02-ki": [
    (m) => m.ki.layout ?? "bottom",
    (f, m) => `
    ${f.device("ki")}${f.fade()}
    ${f.card(
      `<div class="chat">${m.ki.compact ? "" : `<div class="who">Dein KI-Assistent</div>`}
      <div class="q">Was kommt in der Klausur Makro II zu IS-LM dran?</div>
      <div class="a">Laut <b>Folien Kapitel 4</b> vor allem die Verschiebung der IS-Kurve bei Fiskalpolitik und das Gleichgewicht im kurzen Lauf.<br>
      <span class="cite"><i></i>E230 Makro II · Folien Kapitel 4 · S. 14</span></div>
      <div class="q">Und welchen Schnitt habe ich gerade?</div>
      <div class="a">Deine Gesamtnote steht bei <b>2,16</b>, mit 51 von 180 ECTS.</div></div>`,
      m.ki.chat,
    )}
    ${f.headline(["Dein KI-Assistent", "kennt jede F{doc}lie", "und jede Note."], "purple")}`,
  ],

  // The groups' sources as the live data reads them (quellen.json): the Fachschaft's and InOne Consult's Instagram and
  // website, the university's Rundmail.
  "03-gruppen": [
    "top",
    (f, m) => `
    ${f.headline(["Fachschaft,", "Initiativen, Uni:", "alles an einem {pin}rt."], "orange")}
    ${f.device("quellen")}
    ${f.card(
      `<div class="app"><div class="cap">Diese Woche</div>
      ${event("Do", "17.", "Spieleabend der Fachschaft", "insta", "Freie Fachschaft · Instagram")}
      ${event("Fr", "18.", "Bewerbungsschluss InOne Consult", "globe", "InOne Consult · Website")}
      ${event("Mo", "21.", "Weihnachtskonzert des Collegium musicum", "envelope", "Universität Tübingen · Rundmail")}</div>`,
      { from: m.quellen.from, to: m.quellen.to },
    )}`,
  ],

  "04-unterlagen": [
    "bottom",
    (f, m) => `
    ${f.device("modul")}${f.fade()}
    ${f.lift("modul", m.modul.piece, m.modul)}
    ${f.headline(["Neue Folien?", "Schon geladen,", "schon s{folder}rtiert."], "green")}`,
  ],

  // The notifications say what the app's own say (apps/mobile/src/services/notificationText.ts): kind and module code, never a
  // course or assignment title.
  "05-fristen": [
    "top",
    (f, m) => `
    ${f.headline(["Jede Frist,", "jede Prüfung,", "rechtzeitig v{bell}rher."], "red")}
    ${f.device("pruefungen")}
    ${f.stack(
      [
        note("Frist morgen", "Abgabe 4 in S100 morgen, 12:00", "jetzt"),
        note("Anmeldung endet in einer Woche", "Prüfung in B180: bis Mo 18.01.", "9:00"),
      ],
      m.pruefungen.from,
      m.pruefungen.to,
    )}`,
  ],

  "06-studium": [
    "bottom",
    (f, m) => `
    ${f.device("studium")}${f.fade()}
    ${f.lift("studium", m.studium.piece, m.studium)}
    ${f.headline(["Jedes Modul,", "jede N{cap}te,", "bis zum Abschluss."], "blue")}`,
  ],
};

function args(argv) {
  const o = { ids: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--screens" || a === "--device" || a === "--out") {
      if (i + 1 >= argv.length) throw new Error(`${a} needs a value`);
      o[a.slice(2)] = argv[++i];
    } else if (a.startsWith("--")) throw new Error(`unknown option ${a}`);
    else o.ids.push(a);
  }
  if (!o.screens || !DEVICES[o.device])
    throw new Error("usage: store-shots.mjs --screens <dir> --device iphone|ipad [--out <dir>] [<id>…]");
  for (const id of o.ids)
    if (!IMAGES[id]) throw new Error(`unknown image ${id}; known: ${Object.keys(IMAGES).join(", ")}`);
  return o;
}

/**
 * The light shots in `dir` by route name: as sim-shots.yml names them (`<model>-light-<route>.png`, only the model the measurements fit) or
 * plain `<route>.png`. Asking for a route without a shot throws, so no image is written without its screen.
 */
function shotsIn(dir, device) {
  const model = DEVICES[device].shots,
    found = new Map();
  for (const file of fs.readdirSync(dir)) {
    const run = /^(.+)-light-(\w+)\.png$/.exec(file),
      plain = /^(\w+)\.png$/.exec(file);
    if (run && run[1] === model) found.set(run[2], file);
    else if (plain && !found.has(plain[1])) found.set(plain[1], file);
  }
  return (route) => {
    if (!found.has(route)) throw new Error(`no light ${device} shot of "${route}" in ${dir}`);
    return pathToFileURL(path.join(dir, found.get(route))).href;
  };
}

const o = args(process.argv.slice(2));
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.resolve(o.out ?? path.join(root, "artifacts", "store", o.device));
const screens = shotsIn(path.resolve(o.screens), o.device);
const fonts = pathToFileURL(path.join(root, "apps", "mobile", "assets", "fonts")).href;
const d = DEVICES[o.device];
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
const tab = await (
  await browser.newContext({ viewport: { width: d.width, height: d.height }, deviceScaleFactor: d.scale })
).newPage();
for (const id of o.ids.length ? o.ids : Object.keys(IMAGES)) {
  const [layoutOf, body] = IMAGES[id];
  const layout = typeof layoutOf === "function" ? layoutOf(MEASURED[o.device]) : layoutOf;
  const file = path.join(out, `${id}.html`);
  fs.writeFileSync(file, page(o.device, body(frameFor(o.device, layout, screens), MEASURED[o.device]), fonts));
  await tab.goto(pathToFileURL(file).href);
  await tab.evaluate(() => globalThis.document.fonts.ready);
  await tab.screenshot({ path: path.join(out, `${id}.png`) });
  fs.rmSync(file);
  console.log(`ok ${path.join(out, `${id}.png`)}`);
}
await browser.close();
