import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const cli = dirname(
  require.resolve("@expo/cli/package.json", { paths: [dirname(require.resolve("expo/package.json"))] }),
);
const ours = readFileSync(new URL("./public/index.html", import.meta.url), "utf8");
const expos = readFileSync(join(cli, "static/template/index.html"), "utf8");

describe("the page the Windows app and the browser load", () => {
  // An update of Expo may change its template: ours has to follow it.
  it("has every line of Expo's own, in its order", () => {
    const rest = ours.split("\n").map((line) => line.trim());
    for (const line of expos.split("\n").map((one) => one.trim())) {
      const at = rest.indexOf(line);
      expect(at, line).toBeGreaterThanOrEqual(0);
      rest.splice(0, at + 1);
    }
  });

  it("takes the shapes that wake the graphics chip away once the app is there, and no screen reader reads them", () => {
    expect(ours).toMatch(/#root:not\(:empty\) ~ #warm \{\s*display: none;/);
    expect(ours).toMatch(/<div id="root"><\/div>\s*<div id="warm" aria-hidden="true">/);
  });
});
