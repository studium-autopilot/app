import { beforeAll, describe, expect, it } from "vitest";
import { eslint, LOAD_TIMEOUT_MS, loadProject } from "./testing.mjs";

beforeAll(loadProject, LOAD_TIMEOUT_MS);
const rule = "studium/system-dialogs";

/** The rule's findings for `code` as the text of `file` (an app file must be one the project knows): line and message. */
async function findings(code, file = "apps/mobile/src/screens/study/OwnCourses.tsx") {
  const [result] = await eslint.lintText(code, { filePath: file });
  const fatal = result.messages.find((m) => m.fatal);
  if (fatal) throw new Error(fatal.message);
  return result.messages.filter((m) => m.ruleId === rule).map((m) => ({ line: m.line, message: m.message }));
}
const lines = async (code, file) => (await findings(code, file)).map((finding) => finding.line);

describe("studium/system-dialogs", () => {
  it("fails on the review's finding: ActionSheetIOS imported in a screen and Alert.prompt in the deck menu, naming the fix", async () => {
    const sheet = await findings('import { ActionSheetIOS } from "react-native";\nexport const a = () => ActionSheetIOS.showActionSheetWithOptions({ options: [] }, () => undefined);\n');
    expect(sheet).toEqual([
      {
        line: 1,
        message:
          "ActionSheetIOS breaks on Android (it throws when tapped): use showActionSheet from apps/mobile/src/ui/actionSheet.ts or showPrompt from apps/mobile/src/ui/prompt.ts, which take the same arguments and draw the app's own sheet and dialog on Android.",
      },
    ]);
    const prompt = await findings('import { Alert } from "react-native";\nexport const a = () => Alert.prompt("Stapel umbenennen", undefined, [], "plain-text", "Makro");\n', "apps/mobile/src/screens/learning/deckMenus.ts");
    expect(prompt.map((finding) => finding.line)).toEqual([2]);
    expect(prompt[0]?.message).toMatch(/^Alert\.prompt breaks on Android \(it does nothing there\): use showActionSheet .* or showPrompt from apps\/mobile\/src\/ui\/prompt\.ts/);
  });

  it("fails on every other way in: a renamed import, a namespace or default import, a computed name, destructuring", async () => {
    const codes = [
      'import { ActionSheetIOS as Sheet } from "react-native";\nexport const a = Sheet;\n',
      'import { Alert as A } from "react-native";\nexport const a = () => A.prompt("x");\n',
      'import * as RN from "react-native";\nexport const a = () => RN.ActionSheetIOS.showActionSheetWithOptions({ options: [] }, () => undefined);\n',
      'import * as RN from "react-native";\nexport const a = () => RN.Alert.prompt("x");\n',
      'import RN from "react-native";\nexport const a = RN["ActionSheetIOS"];\n',
      'import { Alert } from "react-native";\nexport const a = Alert["prompt"];\n',
      'import { Alert } from "react-native";\nconst { prompt } = Alert;\nexport const a = prompt;\n',
      'import * as RN from "react-native";\nconst { ActionSheetIOS } = RN;\nexport const a = ActionSheetIOS;\n',
    ];
    const results = [];
    for (const code of codes) results.push(await lines(code));
    expect(results).toEqual([[1], [2], [2], [2], [2], [2], [2], [2]]);
  });

  it("fails outside the app too: a script, the Windows app, a test", async () => {
    const code = 'import { ActionSheetIOS } from "react-native";\nexport const a = ActionSheetIOS;\n';
    expect(await lines(code, "scripts/web-shot-probe.mjs")).toEqual([1]);
    expect(await lines(code, "apps/desktop/src/main/probe.ts")).toEqual([1]);
    expect(await lines(code, "apps/mobile/src/ui/format.test.ts")).toEqual([1]);
  });

  it("passes the two modules that wrap them, Alert.alert, other modules' prompt and ActionSheetIOS not from react-native", async () => {
    const sheet = 'import { ActionSheetIOS } from "react-native";\nexport const a = () => ActionSheetIOS.showActionSheetWithOptions({ options: [] }, () => undefined);\n';
    const prompt = 'import { Alert } from "react-native";\nexport const a = () => Alert.prompt("x");\n';
    expect(await lines(sheet, "apps/mobile/src/ui/actionSheet.ts")).toEqual([]);
    expect(await lines(prompt, "apps/mobile/src/ui/prompt.ts")).toEqual([]);
    const fine = [
      'import { Alert } from "react-native";\nexport const a = () => Alert.alert("Löschen?");\n',
      'import { showPrompt } from "../../ui/prompt";\nexport const a = () => showPrompt("x", undefined, []);\n',
      'declare const Alert: { prompt(text: string): void };\nexport const a = () => Alert.prompt("x");\n',
      'import type { ActionSheetIOSOptions } from "react-native";\nexport type O = ActionSheetIOSOptions;\n',
      "export const ActionSheetIOS = { showActionSheetWithOptions() {} };\n",
    ];
    const results = [];
    for (const code of fine) results.push(await lines(code));
    expect(results).toEqual([[], [], [], [], []]);
  });
});
