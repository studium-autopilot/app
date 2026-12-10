import { describe, expect, it } from "vitest";
import { openUrlOf } from "./openUrl.js";

function run(insideDesktopApp) {
  const opened = [];
  const logged = [];
  const openUrl = openUrlOf({ insideDesktopApp: () => insideDesktopApp, open: (url) => void opened.push(url), log: (line) => void logged.push(line) });
  return { openUrl, opened, logged };
}

describe("Linking.openURL in the web export", () => {
  it("asks the Windows app's main process to open the link, and logs nothing", async () => {
    const { openUrl, opened, logged } = run(true);
    await openUrl("https://alma.uni-tuebingen.de/");
    expect(opened).toEqual(["https://alma.uni-tuebingen.de/"]);
    expect(logged).toEqual([]);
  });

  it("only logs it in the web harness, which opens nothing", async () => {
    const { openUrl, opened, logged } = run(false);
    await openUrl("https://alma.uni-tuebingen.de/");
    expect(opened).toEqual([]);
    expect(logged).toEqual(["opened: https://alma.uni-tuebingen.de/"]);
  });
});
