/**
 * What stands round the app in the Store's pictures (`shoot.mjs`): the screenshots' Windows 11 window on the icon's blue, and the
 * 16:9 super hero art drawn from the icon's book.
 *
 * Microsoft's rules for both (learn.microsoft.com › publish-your-app/msix/screenshots-and-images, read 28.12.2026) decide the look:
 * a screenshot carries no added logo, icon or marketing message (its caption does the talking), keeps what matters in the top two
 * thirds and isn't extremely light; the hero art shows no text, no UI and no device, and keeps its subject centred, above the
 * bottom third. So no headlines here, unlike the App Store's images (`scripts/store-frame.mjs`).
 */

/** The canvas in CSS px; at `scale` it is the Store's largest size, 3840 × 2160. */
export const CANVAS = { width: 1600, height: 900, scale: 2.4 };
const TITLE_BAR = 32;
const TOP = 64;
/**
 * The page inside the window. It is taller than the part the canvas shows (`visible`): the window runs off the lower edge, so the
 * text stays large and "Aktualisieren", which floats at the window's foot, covers nothing in the picture. The window may stand up
 * to `play` px higher or lower, so the edge falls between two lines of text.
 */
export const PAGE = { width: 1400, height: 1000, visible: CANVAS.height - TOP - TITLE_BAR, play: 20 };

const BLUE = "#2763ba";
const page = (
  css,
  body,
) => `<!doctype html><html lang="de"><head><meta charset="utf-8"><style>*{box-sizing:border-box;margin:0}
html,body{width:${CANVAS.width}px;height:${CANVAS.height}px;overflow:hidden;background:${BLUE}}${css}</style></head><body>${body}</body></html>`;

/**
 * The page's picture (`png`), its upper `visible` px, in a Windows 11 window with the app's icon and name in its title bar, as
 * Electron opens it.
 */
export function windowPage(png, icon, visible) {
  const src = (bytes) => `data:image/png;base64,${bytes.toString("base64")}`;
  return page(
    `.window{position:absolute;top:${CANVAS.height - TITLE_BAR - visible}px;left:${(CANVAS.width - PAGE.width) / 2}px;width:${PAGE.width}px;border-radius:8px 8px 0 0;overflow:hidden;
box-shadow:0 0 0 1px rgba(10,30,66,.35),0 24px 64px rgba(8,26,60,.45),0 4px 14px rgba(8,26,60,.25)}
.bar{height:${TITLE_BAR}px;background:#f3f3f3;color:#1b1b1b;display:flex;align-items:center;font:400 12px/16px "Segoe UI Variable Text","Segoe UI",sans-serif}
.bar img{width:16px;height:16px;margin:0 12px 0 10px;border-radius:3px}.bar span{flex:1}
.bar i{width:46px;text-align:center;font:400 10px/${TITLE_BAR}px "Segoe Fluent Icons","Segoe MDL2 Assets"}
.app{display:block;width:${PAGE.width}px;height:${PAGE.height}px}`,
    `<div class="window"><div class="bar"><img src="${src(icon)}" alt=""><span>Studium Autopilot</span><i>&#xE921;</i><i>&#xE922;</i><i>&#xE8BB;</i></div>
<img class="app" src="${src(png)}" alt=""></div>`,
  );
}

/** One leaf of the book, both halves in one shape: its outer edge from `[x, y]` down `drop`, the spine from `top` to `foot`. */
function leaf([x, y], drop, top, foot, fill) {
  const half = (side) => {
    const at = (px, py) => `${side * px} ${py}`;
    return `M0 ${top} C${at(50, top - 120)} ${at(x * 0.48, y + 96)} ${at(x, y)} L${at(x - 22, y + drop)} C${at(x * 0.57, y + drop + 44)} ${at(78, foot - 170)} 0 ${foot}Z`;
  };
  return `<path d="${half(1)} ${half(-1)}" fill="${fill}" stroke="${fill}" stroke-width="16" stroke-linejoin="round"/>`;
}

/** The hero art: the icon's open book, wide enough to fill the canvas, its lower leaves in the timetable's module colours. */
export function heroPage() {
  const leaves = [
    leaf([590, 440], 118, 610, 810, "#173f7c"),
    leaf([640, 382], 122, 584, 781, "#7fb9b1"),
    leaf([690, 324], 128, 558, 752, "#e0a9bd"),
    leaf([740, 266], 134, 532, 723, "#b9cb96"),
    leaf([790, 208], 140, 506, 694, "#c4b7e2"),
    leaf([840, 150], 148, 480, 665, "#b4ccf2"),
    leaf([900, 84], 172, 450, 636, "#faf6ee"),
  ].join("");
  return page(
    "svg{display:block}",
    `<svg width="${CANVAS.width}" height="${CANVAS.height}" viewBox="-800 0 1600 900"><g transform="translate(0 -4) scale(.86)">${leaves}</g></svg>`,
  );
}
