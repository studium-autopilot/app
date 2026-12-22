#!/usr/bin/env node
// The App Store images, in the style of T3 Code's listing (scripts/store-frame.mjs), from simulator shots of the demo:
//
//   MSYS_NO_PATHCONV=1 gh workflow run sim-shots.yml --ref main -f appearance=light -f device='iPhone 18 Pro' -f more='--wait 45' \
//     -f routes='heute=/,ki=/ki-assistent,quellen=/quellen,modul=/studium/B180,pruefungen=/pruefungen,studium=/studium'
//   (for the iPad: -f device='iPad Pro 13-inch (M5)' with the routes in store-ipad.mjs), then
//   gh run download <id> -n sim-shots -D <dir>
//   node scripts/store-shots.mjs --screens <dir> --device iphone|ipad [--out <dir>] [<image id>…]
//
// <dir> holds the light shots as the run names them (iPhone-18-Pro-light-heute.png, …; or heute.png); a shot of another model
// doesn't count, since the measurements fit only that one. A route without its shot
// stops the run. Writes <out>/<id>.png (default artifacts/store/<device>/)
// at the store's size: iPhone 6.9" 1320 × 2868, iPad 13" 2064 × 2752. Uploading them to App Store Connect needs Philip's OK.
//
// The iPhone images are below; the iPad's have their own composition (store-ipad.mjs), since a phone's tall layout scaled to a
// 3:4 canvas cut the iPad in half. MEASURED holds the row borders (in points) where the lifted cards start and end. They come
// from the shots and change with the screens: after a layout change, open the new shot, read the borders off, and check that
// no card cuts a row.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { DEVICES, frameFor, page } from "./store-frame.mjs";
import { chat, groupWeek, HEADLINES, LOGIN_ITEMS, LOGIN_LABEL, notes } from "./store-content.mjs";
import { IPAD_IMAGES, IPAD_MEASURED } from "./store-ipad.mjs";

const MEASURED = {
  ki: { chat: { from: 530 } },
  quellen: { from: 204.5, to: 470.5 },
  modul: { piece: { x: 8.5, y: 321, w: 385, h: 261.5 }, coverTop: 273, coverBottom: 582.5 },
  pruefungen: { from: 408.5, to: 590 },
  studium: { piece: { x: 8.5, y: 90.5, w: 385, h: 359.5 }, coverTop: 48, coverBottom: 500 },
};

const hl = (f, id, align) => f.headline(...HEADLINES[id], align);

/** Each iPhone image: its layout and its body, built from the frame helpers and the measurements. */
const IPHONE_IMAGES = {
  "01-ein-login": [
    "hero",
    (f) => `${hl(f, "01-ein-login", "center")}${f.device("heute")}${f.fade()}${f.foot(LOGIN_LABEL, LOGIN_ITEMS)}`,
  ],
  "02-ki": ["bottom", (f, m) => `${f.device("ki")}${f.fade()}${f.card(chat(), m.ki.chat)}${hl(f, "02-ki")}`],
  "03-gruppen": ["top", (f, m) => `${hl(f, "03-gruppen")}${f.device("quellen")}${f.card(groupWeek(), m.quellen)}`],
  "04-unterlagen": [
    "bottom",
    (f, m) => `${f.device("modul")}${f.fade()}${f.lift("modul", m.modul.piece, m.modul)}${hl(f, "04-unterlagen")}`,
  ],
  "05-fristen": [
    "top",
    (f, m) => `${hl(f, "05-fristen")}${f.device("pruefungen")}${f.stack(notes(), m.pruefungen.from, m.pruefungen.to)}`,
  ],
  "06-studium": [
    "bottom",
    (f, m) => `${f.device("studium")}${f.fade()}${f.lift("studium", m.studium.piece, m.studium)}${hl(f, "06-studium")}`,
  ],
};

const SETS = {
  iphone: { images: IPHONE_IMAGES, measured: MEASURED },
  ipad: { images: IPAD_IMAGES, measured: IPAD_MEASURED },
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
  const known = SETS[o.device].images;
  for (const id of o.ids)
    if (!known[id]) throw new Error(`unknown image ${id}; known: ${Object.keys(known).join(", ")}`);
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
const d = DEVICES[o.device],
  { images, measured } = SETS[o.device];
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
const tab = await (
  await browser.newContext({ viewport: { width: d.width, height: d.height }, deviceScaleFactor: d.scale })
).newPage();
for (const id of o.ids.length ? o.ids : Object.keys(images)) {
  const [layout, body] = images[id];
  const file = path.join(out, `${id}.html`);
  fs.writeFileSync(file, page(o.device, body(frameFor(o.device, layout, screens), measured), fonts));
  await tab.goto(pathToFileURL(file).href);
  await tab.evaluate(() => globalThis.document.fonts.ready);
  await tab.screenshot({ path: path.join(out, `${id}.png`) });
  fs.rmSync(file);
  console.log(`ok ${path.join(out, `${id}.png`)}`);
}
await browser.close();
