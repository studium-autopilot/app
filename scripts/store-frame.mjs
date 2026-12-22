// The parts of the App Store images (scripts/store-shots.mjs), after T3 Code's listing: an off-white ground, a three-line bold
// headline (ink / grey / ink) with one letter swapped for a coloured tile, a device frame cut by the canvas or faded out, and
// pieces of the screen lifted out of the frame in place.
//
// Everything is laid out in CSS pixels of a canvas that the device profile renders at its `scale` to the store's pixel size, so
// one set of type sizes serves iPhone and iPad. Positions on the screen are in the device's points (the simulator screenshot's
// pixels over its @2x or @3x), measured on row borders so a card never cuts a row.

export const BG = "#F4F4F5";
const INK = "#0B0B0D",
  GREY = "#A1A1A8";
export const TILE = {
  cobalt: "#2763BB",
  orange: "#F5A729",
  blue: "#1E88FF",
  green: "#30B35A",
  red: "#F2453D",
  purple: "#9B5DE5",
};

/**
 * The store's sizes: iPhone 6.9" (1320 × 2868) and iPad 13" (2064 × 2752). `screen` is the device in points, `frame` the
 * frame's width on the canvas, `layouts` where headline, frame and fade sit when the headline is on top, below, or is the hero,
 * `cardScale` how much smaller our own cards' type is, so a card keeps its size against the device's own text, `shots` the
 * simulator whose shots the measurements fit (sim-shots.yml's file prefix).
 */
export const DEVICES = {
  iphone: {
    width: 1320,
    height: 2868,
    scale: 1,
    screen: { w: 402, h: 874 },
    frame: 1044,
    bezel: 24,
    radius: 168,
    island: true,
    cardScale: 1,
    shots: "iPhone-18-Pro",
    headline: { size: 124, line: 120, side: 96 },
    layouts: {
      top: { headline: 150, device: 640 },
      bottom: { device: 70, fade: [1780, 2200], headline: 2320 },
      hero: { headline: 150, device: 600, fade: [2120, 2420], foot: 2470 },
    },
  },
  // The whole iPad stays in view: a 3:4 canvas has no room for a cut-off frame that still shows a screen's worth. Our cards
  // are sized like the iPad's own panels and break out of one side of the frame instead of spanning it.
  ipad: {
    width: 1290,
    height: 1720,
    scale: 1.6,
    screen: { w: 1032, h: 1376 },
    frame: 944,
    bezel: 22,
    radius: 46,
    island: false,
    cardScale: 0.62,
    shots: "iPad-Pro-13-inch-M5",
    headline: { size: 88, line: 88, side: 96 },
    layouts: {
      top: { headline: 100, device: 430 },
      bottom: { device: 56, headline: 1376 },
      hero: { headline: 100, device: 430 },
    },
  },
};

// White glyphs for the tiles and the source marks, drawn on a 24-unit grid.
const GLYPH = {
  key: `<circle cx="8" cy="12" r="4.2" fill="none" stroke="#fff" stroke-width="2.6"/><path d="M12 12h9M18 12v3.6M21 12v2.6" stroke="#fff" stroke-width="2.6" stroke-linecap="round" fill="none"/>`,
  doc: `<path d="M6.5 3.5h7.5l4.5 4.5v12.5h-12z" fill="#fff"/><path d="M9 12h6.5M9 15.5h6.5" stroke-width="1.8" stroke-linecap="round" style="stroke:var(--tile)"/>`,
  pin: `<path d="M12 21.5s-6.5-6.4-6.5-11.2a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11.2-6.5 11.2z" fill="#fff"/><circle cx="12" cy="10.2" r="2.4" style="fill:var(--tile)"/>`,
  folder: `<path d="M3 7.5a2 2 0 0 1 2-2h4.4l2 2.2H19a2 2 0 0 1 2 2v8.3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" fill="#fff"/>`,
  bell: `<path d="M12 3.5a5.5 5.5 0 0 0-5.5 5.5v4.2L4.8 16.5h14.4l-1.7-3.3V9A5.5 5.5 0 0 0 12 3.5z" fill="#fff"/><path d="M9.8 18.6a2.3 2.3 0 0 0 4.4 0z" fill="#fff"/>`,
  cap: `<path d="M12 4.5 1.8 9.5 12 14.5l10.2-5z" fill="#fff"/><path d="M6.2 12v4.2c1.6 1.6 3.6 2.3 5.8 2.3s4.2-.7 5.8-2.3V12L12 14.9z" fill="#fff"/>`,
  cal: `<rect x="3.5" y="5" width="17" height="15.5" rx="2.6" fill="#fff"/><path d="M3.5 9.8h17" stroke-width="1.8" style="stroke:var(--tile)"/><path d="M8 3v4M16 3v4" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>`,
  mail: `<rect x="2.8" y="5.5" width="18.4" height="13.5" rx="2.4" fill="#fff"/><path d="m3.8 7 8.2 6.2L20.2 7" fill="none" stroke-width="1.8" style="stroke:var(--tile)"/>`,
  fork: `<path d="M7.5 3v7.5M5 3v5a2.5 2.5 0 0 0 5 0V3M7.5 10.5V21M16.5 21V3c-2.2 1.2-3.3 4-3.3 7.2 0 1.8 1.4 2.8 3.3 2.8" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  cards: `<rect x="6" y="3" width="13" height="16" rx="2.2" fill="#fff" opacity=".55"/><rect x="3.5" y="5.5" width="13" height="16" rx="2.2" fill="#fff"/>`,
  pdf: `<path d="M6 2.5h8.5L19.5 7.5v14H6z" fill="#fff" stroke="#c9c9ce" stroke-width=".8"/><path d="M14.5 2.5v5h5" fill="none" stroke="#c9c9ce" stroke-width=".8"/><rect x="4" y="12.5" width="11" height="5.5" rx="1.2" fill="#E5483F"/><text x="9.5" y="16.9" font-size="4.2" font-weight="700" font-family="Inter" fill="#fff" text-anchor="middle">PDF</text>`,
  insta: `<rect x="3.5" y="3.5" width="17" height="17" rx="5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="17" cy="7" r="1.2" fill="currentColor"/>`,
  globe: `<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3.5 12h17M12 3.5c-3 3-3 14 0 17M12 3.5c3 3 3 14 0 17" fill="none" stroke="currentColor" stroke-width="1.6"/>`,
  envelope: `<rect x="3" y="5.5" width="18" height="13" rx="2.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="m4 7 8 6 8-6" fill="none" stroke="currentColor" stroke-width="1.8"/>`,
};
export const svg = (name, size) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${GLYPH[name]}</svg>`;

/** The helpers for one device and one layout; `src` gives a screen's file URL by its route name. */
export function frameFor(deviceName, layoutName, src) {
  const d = DEVICES[deviceName],
    lay = d.layouts[layoutName];
  const left = (d.width - d.frame) / 2,
    scrW = d.frame - 2 * d.bezel,
    pt = scrW / d.screen.w,
    scrH = Math.round(d.screen.h * pt);
  const frameH = scrH + 2 * d.bezel,
    cardW = Math.round(d.frame * 1.09);
  /** Where a screen point lands on the canvas. */
  const y = (p) => Math.round(lay.device + d.bezel + p * pt);

  const headline = (lines, tile, align = "left") => {
    const top = lay.headline;
    const html = lines.map((t, i) => {
      const text = t.replace(
        /\{(\w+)\}/g,
        (_, g) => `<span class="tile" style="--tile:${TILE[tile]}">${svg(g, 64)}</span>`,
      );
      return `<div class="l ${i === 1 ? "grey" : "ink"}">${text}</div>`;
    });
    return `<h1 class="hl ${align}" style="top:${top}px">${html.join("")}</h1>`;
  };

  const device = (screen) => {
    const buttons = d.island
      ? [
          ["left", 0.16, 0.04],
          ["left", 0.23, 0.07],
          ["left", 0.32, 0.07],
          ["right", 0.26, 0.11],
        ]
      : [
          ["top-r", 0.08, 0.06],
          ["top-r", 0.16, 0.06],
        ];
    const btn = buttons.map(([side, at, len]) =>
      side === "top-r"
        ? `<i class="btn h" style="top:-7px;right:${Math.round(d.frame * at)}px;width:${Math.round(d.frame * len)}px"></i>`
        : `<i class="btn" style="${side}:-9px;top:${Math.round(frameH * at)}px;height:${Math.round(frameH * len)}px"></i>`,
    );
    const cam = d.island ? `<span class="island"></span>` : `<span class="cam"></span>`;
    return `<div class="device" style="top:${lay.device}px;left:${left}px;width:${d.frame}px;height:${frameH}px;padding:${d.bezel}px;border-radius:${d.radius}px">
      ${btn.join("")}${d.island ? "" : cam}
      <div class="screen" style="width:${scrW}px;height:${scrH}px;border-radius:${d.radius - d.bezel}px">
        <img src="${src(screen)}" style="width:${scrW}px">${d.island ? cam : ""}</div></div>`;
  };

  /**
   * A piece of the screen (`x, y, w, h` in points) lifted out in place: the card spans exactly the rows from `coverTop` to
   * `coverBottom` (points, on row borders), so it covers its original and its neighbours whole; nothing shows twice and no row
   * is cut. It is centred on the piece sideways and scaled to fill that height.
   */
  const lift = (screen, r, { coverTop, coverBottom, radius = 40 }) => {
    const top = y(coverTop),
      height = y(coverBottom) - top,
      k = height / r.h,
      width = Math.round(r.w * k);
    const cx = left + d.bezel + (r.x + r.w / 2) * pt;
    return `<div class="pop crop" style="left:${Math.round(cx - width / 2)}px;top:${top}px;width:${width}px;height:${height}px;border-radius:${radius}px">
      <img src="${src(screen)}" style="width:${Math.round(d.screen.w * k)}px;left:${-Math.round(r.x * k)}px;top:${-Math.round(r.y * k)}px"></div>`;
  };

  /**
   * Our own card's content at the device's `cardScale`, filling the card. `zoom` rather than a transform, so a card without a
   * fixed height takes its content's scaled height.
   */
  const scaled = (html) => (d.cardScale === 1 ? html : `<div class="scaled" style="zoom:${d.cardScale}">${html}</div>`);

  /**
   * Where a card of width `w` sits sideways: centred over the frame by default, or breaking out of its `left` or `right` edge by
   * `out` canvas pixels.
   */
  const across = ({ w = cardW, side = "center", out = 0 }) =>
    side === "left" ? left - out : side === "right" ? left + d.frame + out - w : Math.round((d.width - w) / 2);

  /**
   * A card of our own between two row borders (points; above the screen's top is negative), or from a row border down to its
   * content's height.
   */
  const card = (html, { from, to, cls = "", ...place }) => {
    const top = y(from),
      w = place.w ?? cardW,
      height = to === undefined ? "" : `;height:${y(to) - top}px`;
    return `<div class="pop ${cls}" style="left:${across(place)}px;top:${top}px;width:${w}px${height}">${scaled(html)}</div>`;
  };

  /**
   * Cards stacked between two row borders, like iOS notifications: the gaps show no half rows. `blur` softens the screen behind
   * them (on the iPhone, where they span it).
   */
  const stack = (htmls, from, to, { gap = 18, blur = true, ...place } = {}) => {
    const top = y(from),
      bottom = y(to),
      w = place.w ?? cardW,
      h = Math.floor((bottom - top - gap * (htmls.length - 1)) / htmls.length);
    const behind = blur
      ? `<div class="behind" style="left:${left + d.bezel}px;width:${scrW}px;top:${top}px;height:${bottom - top}px"></div>`
      : "";
    return (
      behind +
      htmls
        .map(
          (x, i) =>
            `<div class="pop glass" style="left:${across(place)}px;top:${top + i * (h + gap)}px;width:${w}px;height:${h}px">${scaled(x)}</div>`,
        )
        .join("")
    );
  };

  /** The services as a dock on the frame's lower edge (iPad), with the label above its tiles. */
  const dock = (label, items, { bottom = 44 } = {}) =>
    `<div class="dock" style="bottom:${bottom}px"><p>${label}</p>
    <div class="tiles">${items.map(([g, t]) => `<div><span>${svg(g, 64)}</span>${t}</div>`).join("")}</div></div>`;

  const fade = () => {
    if (!lay.fade) return "";
    const [from, to] = lay.fade;
    return `<div class="fade" style="top:${from}px;height:${d.height - from}px;background:linear-gradient(to bottom,rgba(244,244,245,0),${BG} ${to - from}px)"></div>`;
  };

  const foot = (label, items) => `<div class="foot" style="top:${lay.foot}px"><p>${label}</p>
    <div class="tiles">${items.map(([g, t]) => `<div><span>${svg(g, 64)}</span>${t}</div>`).join("")}</div></div>`;

  return { headline, device, lift, card, stack, fade, foot, dock };
}

/** The page around one image; `fonts` is the folder holding VollkornLF-Medium.ttf. */
export function page(deviceName, body, fonts) {
  const d = DEVICES[deviceName],
    hl = d.headline;
  return `<!doctype html><html lang="de"><head><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:opsz,wght@14..32,400..700&display=block">
<style>@font-face{font-family:Vollkorn;src:url(${fonts}/VollkornLF-Medium.ttf)}
html,body{width:${d.width}px;height:${d.height}px}
.hl{left:${hl.side}px;right:${hl.side}px;font:700 ${hl.size}px/${hl.line}px Inter,sans-serif}
${CSS}</style></head><body>${body}</body></html>`;
}

const CSS = `*{box-sizing:border-box;margin:0}
html,body{overflow:hidden;background:${BG}}
body{position:relative;font-family:Inter,system-ui,sans-serif;color:${INK};-webkit-font-smoothing:antialiased}
.hl{position:absolute;font-variation-settings:"opsz" 32;letter-spacing:-.03em;z-index:5}
.hl.center{text-align:center}
.l{white-space:nowrap}.l.grey{color:${GREY}}
.tile{display:inline-grid;place-items:center;width:.66em;height:.66em;border-radius:.17em;background:var(--tile);vertical-align:-.03em;margin:0 .02em}
.tile svg{width:.48em;height:.48em}
.device{position:absolute;background:#0d0d0f;box-shadow:inset 0 0 0 3px #3a3a3f,inset 0 0 0 7px #121214,0 50px 90px -30px rgba(0,0,0,.28)}
.btn{position:absolute;width:10px;background:#1c1c1f;border-radius:4px}.btn.h{width:auto;height:10px}
.screen{position:relative;overflow:hidden;background:#FBF8F1}.screen img{position:absolute;left:0;top:0}
.island{position:absolute;left:50%;top:1.3%;width:31%;height:4.2%;transform:translateX(-50%);background:#000;border-radius:999px}
.cam{position:absolute;left:50%;top:7px;width:9px;height:9px;margin-left:-4px;border-radius:50%;background:#1d1f24}
.fade{position:absolute;left:0;right:0;z-index:3}
.pop{position:absolute;z-index:4;background:#FFFDF8;border-radius:40px;box-shadow:0 2px 0 rgba(0,0,0,.02),0 40px 90px -20px rgba(20,20,30,.22),0 0 0 1.5px rgba(0,0,0,.04);overflow:hidden}
.crop img{position:absolute;max-width:none}
.scaled{height:100%}
.behind{position:absolute;z-index:4;backdrop-filter:blur(30px);background:rgba(251,248,241,.5)}
.glass{background:rgba(250,250,252,.95);backdrop-filter:blur(40px) saturate(1.4);border-radius:48px}
.app{padding:44px 48px;height:100%;display:flex;flex-direction:column;justify-content:center}
.cap{font:600 26px/1 Inter;letter-spacing:.08em;text-transform:uppercase;color:#7b776e;margin-bottom:26px}
.row{display:flex;gap:28px;align-items:flex-start;padding:30px 0;border-top:2px solid #ece7dc}.row:first-of-type{border-top:0}
.when{flex:0 0 112px;text-align:center;border-radius:20px;background:#efe9fb;padding:14px 0;font:600 26px/1.25 Inter;color:#4b3a8c}
.when b{display:block;font-size:40px}
.what{flex:1;min-width:0}.what .t{font:500 40px/1.22 Inter;letter-spacing:-.01em}
.src{display:flex;gap:12px;align-items:center;margin-top:10px;font:500 30px/1 Inter;color:#7b776e}.src svg{width:34px;height:34px}
.note{display:flex;gap:30px;align-items:center;padding:36px 40px;height:100%}
.note .ic{flex:0 0 104px;height:104px;border-radius:24px;background:${TILE.cobalt};display:grid;place-items:center}
.note .tx{flex:1;min-width:0;font:400 38px/1.25 Inter}.note .tx b{font-weight:600}
.note .tm{align-self:flex-start;font:400 30px/1 Inter;color:#8a8a90}
.chat{padding:46px 48px;display:flex;flex-direction:column;gap:30px;background:#fff}
.who{font:600 26px/1 Inter;letter-spacing:.08em;text-transform:uppercase;color:#9a978f}
.q{align-self:flex-end;max-width:80%;background:#ECEBE7;border-radius:40px;padding:26px 36px;font:400 38px/1.3 Inter}
.a{font:400 38px/1.42 Inter;color:#1d1d1f}.a b{font-weight:600}
.cite{display:inline-flex;gap:10px;align-items:center;margin-top:16px;border-radius:999px;border:2px solid #e3e1dc;padding:10px 22px 10px 16px;font:500 28px/1 Inter;color:#55534d}
.cite i{width:30px;height:30px;border-radius:8px;background:${TILE.cobalt};display:inline-block}
.files{padding:40px 48px 26px;background:#fff}
.files .path{font:500 26px/1.2 Inter;color:#8a8a90}
.files .dir{font:700 48px/1.2 Inter;letter-spacing:-.02em;margin:8px 0 14px}
.file{display:flex;gap:24px;align-items:center;padding:22px 0;border-top:2px solid #ececef}
.file svg{flex:0 0 64px}.fn{min-width:0}
.fn .t{font:500 32px/1.25 Inter;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.fn .d{font:400 26px/1.3 Inter;color:#8a8a90}
.foot{position:absolute;left:0;right:0;z-index:5;text-align:center}
.foot p{font:500 36px/1 Inter;color:#55555c;margin-bottom:40px}
.tiles{display:flex;justify-content:center;gap:34px}
.tiles div{display:flex;flex-direction:column;align-items:center;gap:18px;font:500 28px/1 Inter;color:#55555c}
.tiles span{--tile:${INK};width:124px;height:124px;border-radius:32px;background:${INK};display:grid;place-items:center}
.dock{position:absolute;left:50%;transform:translateX(-50%);z-index:5;padding:30px 44px 34px;border-radius:52px;text-align:center;
background:rgba(250,250,252,.86);backdrop-filter:blur(36px) saturate(1.5);box-shadow:0 0 0 1.5px rgba(0,0,0,.05),0 40px 80px -24px rgba(20,20,30,.3)}
.dock p{font:500 24px/1 Inter;color:#55555c;margin-bottom:24px}
.dock .tiles{gap:30px}.dock .tiles div{gap:12px;font-size:20px}
.dock .tiles span{width:84px;height:84px;border-radius:22px}.dock .tiles svg{width:48px;height:48px}`;
