/**
 * The wait page's QR code reads back as the link it was drawn for: the SVG's own path rasterised as a camera would see it and
 * decoded by a reader that shares nothing with the encoder, at a token's real length and at the longest a token may be.
 */
import jsQR from "jsqr";
import { describe, expect, it } from "vitest";
import { qrSvg } from "./qrSvg";

const SCALE = 6;

/** The SVG's dark rectangles (`M x y h w v1 h-w z`) on white, as RGBA pixels. */
function rasterise(svg: string): { data: Uint8ClampedArray; width: number } {
  const box = Number(/viewBox="0 0 (\d+) \d+"/.exec(svg)?.[1]);
  const width = box * SCALE;
  const data = new Uint8ClampedArray(width * width * 4).fill(255);
  for (const [, x, y, w] of svg.matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)) {
    for (let py = Number(y) * SCALE; py < (Number(y) + 1) * SCALE; py++) {
      for (let px = Number(x) * SCALE; px < (Number(x) + Number(w)) * SCALE; px++) data.fill(0, (py * width + px) * 4, (py * width + px) * 4 + 3);
    }
  }
  return { data, width };
}

describe("the QR code", () => {
  it.each([
    ["a token as GET /authorize seals it", `https://mcp.studium-autopilot.de/approve/${"Ab3_-".repeat(31)}x`],
    ["the longest token the app takes", `https://mcp.studium-autopilot.de/approve/${"Z9".repeat(300)}`],
  ])("reads back as the link: %s", (_name, link) => {
    const svg = qrSvg(link, "QR-Code");
    expect(svg).toMatch(/^<svg class="qr" role="img" aria-label="QR-Code" viewBox="0 0 \d+ \d+"/);
    const { data, width } = rasterise(svg);
    expect(jsQR(data, width, width, { inversionAttempts: "dontInvert" })?.data).toBe(link);
  });

  it("keeps four light modules round the code, and escapes its label", () => {
    const svg = qrSvg("https://example.org/", 'a "quoted" <label>');
    expect(svg).toContain('aria-label="a &quot;quoted&quot; &lt;label&gt;"');
    const starts = [...svg.matchAll(/M(\d+) (\d+)h/g)].flatMap(([, x, y]) => [Number(x), Number(y)]);
    expect(Math.min(...starts)).toBe(4);
  });
});
