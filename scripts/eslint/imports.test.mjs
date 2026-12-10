/**
 * The app's import limits in eslint.config.mjs (`TESTING_IMPORT`, `MERGE_IMPORT`; seventh review of 25.11.): code outside tests
 * imports no `testing/` helper, and only `services/sync` imports `mergeWrite`.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { eslint, LOAD_TIMEOUT_MS, loadProject } from "./testing.mjs";

beforeAll(loadProject, LOAD_TIMEOUT_MS);

/** The lines `no-restricted-imports` rejects in `code` as the text of `file` (one the project knows). */
async function findings(code, file) {
  const [result] = await eslint.lintText(code, { filePath: file });
  const fatal = result.messages.find((m) => m.fatal);
  if (fatal) throw new Error(fatal.message);
  return result.messages.filter((m) => m.ruleId === "no-restricted-imports").map((m) => m.line);
}

const STUDY = "apps/mobile/src/services/studyActions.ts";
const SYNC = "apps/mobile/src/services/sync/runSync.ts";

describe("the app's import limits", () => {
  it("reject a testing/ helper in the app's code, from data/ itself and from elsewhere, also in services/sync", async () => {
    const results = [
      await findings('import { syncedTx } from "../data/testing/syncedTx";\nexport const a = syncedTx;\n', STUDY),
      await findings('import { syncedTx } from "./testing/syncedTx";\nexport const a = syncedTx;\n', "apps/mobile/src/data/userRows.ts"),
      await findings('import { syncedTx } from "../../data/testing/syncedTx";\nexport const a = syncedTx;\n', SYNC),
      await findings('import { openNodeDb } from "../src/data/testing/nodeDb";\nexport const a = openNodeDb;\n', "apps/mobile/app/aktualisierungen.tsx"),
    ];
    expect(results).toEqual([[1], [1], [1], [1]]);
  });

  it("reject mergeWrite outside services/sync, also through a namespace import, and pass it there", async () => {
    const results = [
      await findings('import { mergeWrite } from "./rowWrite";\nexport const a = mergeWrite;\n', STUDY),
      await findings('import * as rows from "./rowWrite";\nexport const a = rows;\n', STUDY),
      await findings('import { mergeWrite } from "../services/rowWrite";\nexport const a = mergeWrite;\n', "apps/mobile/src/state/connections.ts"),
      await findings('import { mergeWrite } from "../rowWrite";\nexport const a = mergeWrite;\n', SYNC),
    ];
    expect(results).toEqual([[1], [1], [1], []]);
  });

  it("pass the other writes from rowWrite.ts, and testing/ helpers in tests and testing/ folders", async () => {
    const results = [
      await findings('import { syncedWrite, writeEvent, writeRows } from "./rowWrite";\nexport const a = [syncedWrite, writeEvent, writeRows];\n', STUDY),
      await findings('import { syncedTx } from "../data/testing/syncedTx";\nexport const a = syncedTx;\n', "apps/mobile/src/services/rowWrite.test.ts"),
      await findings('import { syncedTx } from "../../../data/testing/syncedTx";\nexport const a = syncedTx;\n', "apps/mobile/src/services/sync/testing/hookedRuntime.ts"),
    ];
    expect(results).toEqual([[], [], []]);
  });
});
