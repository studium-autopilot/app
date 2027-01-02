/** Asks the built `widgets.exe` for cards (`src/widgets/Program.cs`). Run by the smoke test, as only Windows runs the program. */
import { spawnSync } from "node:child_process";
import { WIDGETS_EXE } from "./widgets.mjs";

const data = { entries: [{ title: "übermorgen" }] };
const FILE = JSON.stringify({ next: { template: { type: "AdaptiveCard" }, data } });

const CASES = [
  ["as the app wrote it", FILE, "next", data],
  ["for a widget the app wrote nothing for", FILE, "week", {}],
  ["before the app wrote anything", "", "next", {}],
  ["with a file that was cut off", FILE.slice(0, 40), "next", {}],
];

/** Throws with the cases that came out otherwise. */
export function checkWidgets(exe = WIDGETS_EXE) {
  const wrong = CASES.flatMap(([what, file, widget, expected]) => {
    const result = spawnSync(exe, ["check"], { input: JSON.stringify({ file, widget }), encoding: "utf8" });
    if (result.status !== 0) return [`${what}: ${result.error?.message ?? result.stderr}`];
    return result.stdout === JSON.stringify(expected) ? [] : [`${what}: ${result.stdout}`];
  });
  if (wrong.length > 0) throw new Error(`widgets.exe hands over the wrong card:\n  ${wrong.join("\n  ")}`);
  return CASES.length;
}
