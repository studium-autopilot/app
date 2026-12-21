/**
 * A QR code as inline SVG, for the wait page's link (docs/connector.md › Approving in the app): the page loads nothing (CSP
 * `default-src 'none'`), so the code is drawn in its own markup. Dark modules on white with the four-module quiet zone the standard
 * asks for, in every colour scheme, since many cameras read only dark on light. Error correction M, toqr's default.
 */
import { toQR } from "toqr";

/** The quiet zone around the code, in modules (ISO/IEC 18004). */
const QUIET = 4;

/** The modules of `text`, a row of `size` after another: 1 dark, 0 light. */
export function qrModules(text: string): { size: number; modules: Uint8Array } {
  const modules = toQR(text);
  return { size: Math.round(Math.sqrt(modules.length)), modules };
}

const attribute = (text: string) =>
  text.replace(/[&<>"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char] ?? char);

/** `text` as an SVG of one path: each run of dark modules in a row is one rectangle. `label` names it for screen readers. */
export function qrSvg(text: string, label: string): string {
  const { size, modules } = qrModules(text);
  const runs: string[] = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size;) {
      if (!modules[y * size + x]) {
        x++;
        continue;
      }
      const start = x;
      while (x < size && modules[y * size + x]) x++;
      runs.push(`M${start + QUIET} ${y + QUIET}h${x - start}v1h${start - x}z`);
    }
  }
  const box = size + 2 * QUIET;
  return (
    `<svg class="qr" role="img" aria-label="${attribute(label)}" viewBox="0 0 ${box} ${box}" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">` +
    `<rect width="${box}" height="${box}" fill="#fff"/><path fill="#000" d="${runs.join("")}"/></svg>`
  );
}
