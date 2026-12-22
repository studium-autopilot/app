// Proves oxlint.config.mjs (including scripts/oxlint-guardrails.mjs and eslint-plugin-studium) enforces every architectural
// guardrail in AGENTS.md and preserves each documented exception, plus tests scripts/check-deps.mjs lockfile comparison.
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { lockfileMismatch } from "./check-deps.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const oxlintBin = join(root, "node_modules", "oxlint", "bin", "oxlint");
const oxlintConfigUrl = pathToFileURL(join(root, "oxlint.config.mjs")).href;
const guardrailsPlugin = join(root, "scripts", "oxlint-guardrails.mjs");
const studiumPlugin = join(root, "eslint-plugin-studium", "index.mjs");

function runOxlintInFixture(files) {
  const dir = mkdtempSync(join(tmpdir(), "sa-lint-guardrails-"));
  try {
    writeFileSync(
      join(dir, "oxlint.config.mjs"),
      [
        `import base from ${JSON.stringify(oxlintConfigUrl)};`,
        `export default { ...base, jsPlugins: [${JSON.stringify(guardrailsPlugin)}, { name: "studium", specifier: ${JSON.stringify(studiumPlugin)} }] };`,
      ].join("\n") + "\n",
    );
    for (const [rel, content] of Object.entries(files)) {
      const full = join(dir, rel);
      mkdirSync(dirname(full), { recursive: true });
      writeFileSync(full, content);
    }
    const res = spawnSync(
      process.execPath,
      [oxlintBin, "-c", join(dir, "oxlint.config.mjs"), "--format", "json", "."],
      {
        cwd: dir,
        encoding: "utf8",
      },
    );
    if (res.error) throw res.error;
    if (res.status !== 0 && res.status !== 1) {
      throw new Error(`oxlint exited with ${res.status}:\n${res.stderr || res.stdout}`);
    }
    const byFile = new Map();
    for (const d of JSON.parse(res.stdout).diagnostics) {
      const key = d.filename.replaceAll("\\", "/");
      byFile.set(key, [...(byFile.get(key) ?? []), d.code]);
    }
    return byFile;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("lint guardrails (oxlint + jsPlugins)", () => {
  it("enforces all standard, UI component-library, Hermes, and custom AST guardrails with documented exceptions", () => {
    const over300 = Array.from({ length: 301 }, (_, i) => `export const v${i} = ${i};`).join("\n");
    const under300WithComments = [
      ...Array.from({ length: 200 }, (_, i) => `// comment ${i}\n`),
      ...Array.from({ length: 250 }, (_, i) => `export const v${i} = ${i};`),
    ].join("\n");

    const byFile = runOxlintInFixture({
      "packages/core/src/over300.ts": over300,
      "packages/core/src/ok300.ts": under300WithComments,
      "packages/core/src/standard.ts": [
        'import { Foo } from "./types";',
        "export function fn(_ok: number, unused: Foo) { return 1; }",
      ].join("\n"),
      "apps/mobile/src/hooks.tsx": [
        'import { useState } from "react";',
        "export function Bad(flag: boolean) { if (flag) { const [x] = useState(0); return x; } return 0; }",
      ].join("\n"),
      "apps/mobile/app/badProtected.tsx": [
        "export const Bad = () => (",
        "  <>",
        "    <Stack.Protected guard={ok} />",
        '    <Stack.Protected guard={ok} redirectTo="" />',
        "    <Stack.Protected guard={ok} redirectTo={undefined} />",
        "    <Stack.Protected guard={ok} redirectTo={null} />",
        '    <Stack.Protected guard={ok} redirectTo="/login" />',
        "  </>",
        ");",
      ].join("\n"),
      "apps/mobile/src/badMobile.ts": [
        'import { ActionSheetIOS, Alert, Text } from "react-native";',
        'import { fakeTx } from "./data/testing/syncedTx";',
        'import { mergeWrite } from "./data/rowWrite";',
        'export const bad = [ActionSheetIOS, Text, fakeTx, mergeWrite, Alert.prompt("x")];',
      ].join("\n"),
      "apps/mobile/src/screens/badTokens.tsx": [
        'import { HStack } from "@expo/ui/swift-ui";',
        'import { Button } from "../ui/primitives/Button";',
        'import { RADIUS } from "../ui/tokens";',
        'import { chartPure } from "../ui/charts/pure";',
        'export const bad = [HStack, Button, RADIUS, chartPure, { color: "#123456", borderRadius: 8 }];',
      ].join("\n"),
      "apps/mobile/src/services/sync/okMerge.ts": [
        'import { mergeWrite } from "../../data/rowWrite";',
        "export const ok = mergeWrite;",
      ].join("\n"),
      "apps/mobile/src/services/sync/badSync.ts": [
        'import { ActionSheetIOS } from "react-native";',
        'import { fakeTx } from "../../data/testing/syncedTx";',
        "export const bad = [ActionSheetIOS, fakeTx];",
      ].join("\n"),
      "apps/mobile/src/ui/chrome/actionSheet.ts":
        'import { ActionSheetIOS } from "react-native";\nexport const ok = ActionSheetIOS;\n',
      "apps/mobile/src/ui/chrome/prompt.ts":
        'import { Alert } from "react-native";\nexport const ok = () => Alert.prompt("x");\n',
      "apps/mobile/src/data/testing/okHelper.ts":
        'import { fakeTx } from "../testing/other";\nexport const ok = fakeTx;\n',
      "scripts/badJs.mjs": "const a = 1; a = 2; export const o = { k: 1, k: 2 };\n",
      "packages/core/src/badPkg.ts": [
        'import fs from "node:fs";',
        'import path from "path";',
        'import { View } from "react-native";',
        'import * as Crypto from "expo-crypto";',
        'const localeCompare = "key";',
        "export const okComputed = ({ key: 1 })[localeCompare];",
        'export const bad = [fs, path, View, Crypto, Intl, Buffer, process, new Date(), Date(), Date.now(), Date["parse"]("2026-01-01"), globalThis["Date"], "a".toLocaleLowerCase(), "a"["localeCompare"]("b")];',
      ].join("\n"),
      "packages/core/src/time/okTime.ts": "export const ok = new Date();\n",
      "packages/core/src/time/badTimeLocale.ts": 'export const bad = "a".localeCompare("b");\n',
      "packages/connector/src/badConn.ts": "export const bad = [fetch, console];\n",
      "packages/connector/src/testing.ts": "export const ok = [fetch, console];\n",
      "packages/connector/src/sub/testing.ts": "export const bad = [fetch, console, Intl];\n",
      "packages/relay/src/badRelay.ts": "export const bad = [crypto, globalThis.crypto, TextEncoder];\n",
      "packages/relay/src/testing/okRelay.ts": "export const ok = [crypto, globalThis.crypto, TextEncoder];\n",
      "packages/relay/src/testing/badRelayBuf.ts": "export const bad = Buffer;\n",
      "packages/core/src/ok.test.ts":
        'import fs from "node:fs";\nexport const ok = [fs, Intl, Buffer, process, new Date(), "a".localeCompare("b")];\n',
      "apps/desktop/src/badCrossApp.ts": 'import { x } from "../../mobile/src/native/desktopBridge";\nexport { x };\n',
      "apps/desktop/src/badCrossApp.test.ts": 'import { x } from "../../mobile/src/data/migrations";\nexport { x };\n',
    });

    expect(byFile.get("packages/core/src/over300.ts")).toContain("eslint(max-lines)");
    expect(byFile.get("packages/core/src/ok300.ts")).toBeUndefined();
    expect(byFile.get("packages/core/src/standard.ts")).toEqual(
      expect.arrayContaining(["typescript(consistent-type-imports)", "eslint(no-unused-vars)"]),
    );
    expect(byFile.get("apps/mobile/src/hooks.tsx")).toContain("react-hooks(rules-of-hooks)");
    expect(byFile.get("apps/mobile/app/badProtected.tsx")).toEqual([
      "sa(protected-redirect-to)",
      "sa(protected-redirect-to)",
      "sa(protected-redirect-to)",
      "sa(protected-redirect-to)",
    ]);

    const badMobile = byFile.get("apps/mobile/src/badMobile.ts") ?? [];
    expect(badMobile.filter((c) => c === "eslint(no-restricted-imports)")).toHaveLength(4);
    expect(badMobile).toContain("eslint(no-restricted-properties)");
    expect(byFile.get("apps/mobile/src/screens/badTokens.tsx")).toEqual(
      expect.arrayContaining(["eslint(no-restricted-imports)", "studium(no-raw-colors)", "studium(radius-token)"]),
    );
    expect(
      (byFile.get("apps/mobile/src/screens/badTokens.tsx") ?? []).filter((c) => c === "eslint(no-restricted-imports)"),
    ).toHaveLength(1);
    expect(byFile.get("apps/mobile/src/services/sync/okMerge.ts")).toBeUndefined();
    expect(
      (byFile.get("apps/mobile/src/services/sync/badSync.ts") ?? []).filter(
        (c) => c === "eslint(no-restricted-imports)",
      ),
    ).toHaveLength(2);
    expect(byFile.get("apps/mobile/src/ui/chrome/actionSheet.ts")).toBeUndefined();
    expect(byFile.get("apps/mobile/src/ui/chrome/prompt.ts")).toBeUndefined();
    expect(byFile.get("apps/mobile/src/data/testing/okHelper.ts")).toBeUndefined();

    const badPkg = byFile.get("packages/core/src/badPkg.ts") ?? [];
    expect(badPkg.filter((c) => c === "eslint(no-restricted-imports)")).toHaveLength(4);
    expect(badPkg.filter((c) => c === "eslint(no-restricted-globals)")).toHaveLength(3);
    expect(badPkg.filter((c) => c === "sa(no-date)")).toHaveLength(5);
    expect(badPkg.filter((c) => c === "sa(no-locale)")).toHaveLength(2);
    expect(byFile.get("packages/core/src/time/okTime.ts")).toBeUndefined();
    expect(byFile.get("packages/core/src/time/badTimeLocale.ts")).toEqual(["sa(no-locale)"]);

    expect(byFile.get("scripts/badJs.mjs")).toEqual(
      expect.arrayContaining(["eslint(no-const-assign)", "eslint(no-dupe-keys)"]),
    );
    expect(
      (byFile.get("packages/connector/src/badConn.ts") ?? []).filter((c) => c === "eslint(no-restricted-globals)"),
    ).toHaveLength(2);
    expect(byFile.get("packages/connector/src/testing.ts")).toBeUndefined();
    expect(
      (byFile.get("packages/connector/src/sub/testing.ts") ?? []).filter((c) => c === "eslint(no-restricted-globals)"),
    ).toHaveLength(1);

    const badRelay = byFile.get("packages/relay/src/badRelay.ts") ?? [];
    expect(badRelay.filter((c) => c === "eslint(no-restricted-globals)")).toHaveLength(2);
    expect(badRelay).toContain("eslint(no-restricted-properties)");
    expect(byFile.get("packages/relay/src/testing/okRelay.ts")).toBeUndefined();
    expect(byFile.get("packages/relay/src/testing/badRelayBuf.ts")).toContain("eslint(no-restricted-globals)");
    expect(byFile.get("packages/core/src/ok.test.ts")).toBeUndefined();
    expect(byFile.get("apps/desktop/src/badCrossApp.ts")).toContain("eslint(no-restricted-imports)");
    expect(byFile.get("apps/desktop/src/badCrossApp.test.ts")).toContain("eslint(no-restricted-imports)");
  });

  it("makes the app's counted nouns, ' · ' lines and dates go through ui/text and core/time", () => {
    const bad = [
      'export const suffix = (n: number) => `${n} Termin${n === 1 ? "" : "e"}`;',
      'export const whole = (n: number) => (n === 1 ? "1 Termin" : `${n} Termine`);',
      'export const negated = (n: number) => (n !== 1 ? `${n} Karten` : "eine Karte");',
      "export const joined = (a: string, b: string) => `${a} · ${b}`;",
      'export const list = (xs: string[]) => xs.join(" · ");',
      'export const day = new Date("2026-01-01");',
      "export const parsed = (s: string) => Date.parse(s);",
      'export const words = "Zugangsdaten prüfen";',
    ].join("\n");
    const ok = [
      'export const wording = (n: number) => (n === 1 ? "im Semester" : `im ${n}. Semester`);',
      'export const fixed = "Mo · Di";',
      'export const own = "Eigene Dateien";',
      "export const now = new Date(0);",
    ].join("\n");
    const byFile = runOxlintInFixture({
      "apps/mobile/src/screens/badText.ts": bad,
      "apps/mobile/src/screens/okText.ts": ok,
      "apps/mobile/src/ui/text/words.ts": bad.split("\n").slice(0, 5).join("\n"),
    });
    const codes = byFile.get("apps/mobile/src/screens/badText.ts") ?? [];
    expect(codes.filter((c) => c === "sa(no-hand-plural)")).toHaveLength(3);
    expect(codes.filter((c) => c === "sa(no-hand-joined-parts)")).toHaveLength(2);
    expect(codes.filter((c) => c === "sa(no-date-string)")).toHaveLength(2);
    expect(codes.filter((c) => c === "sa(vocabulary)")).toHaveLength(1);
    expect(byFile.get("apps/mobile/src/screens/okText.ts")).toBeUndefined();
    expect(byFile.get("apps/mobile/src/ui/text/words.ts")).toBeUndefined();
  });

  it("keeps storage and the network out of screens, and the Mensa feed out of a refresh", () => {
    const byFile = runOxlintInFixture({
      "apps/mobile/src/screens/badScreen.ts": [
        'import * as SQLite from "expo-sqlite";',
        'import { readRows } from "../../data/rows";',
        "export const go = () => fetch(String(SQLite) + String(readRows));",
      ].join("\n"),
      "apps/mobile/src/screens/okScreen.ts": 'import type { Row } from "../../data/rows";\nexport type R = Row;',
      "apps/mobile/src/services/refresh.ts": 'import { loadMensa } from "../state/mensa";\nexport const r = loadMensa;',
      "apps/mobile/src/screens/learning/badPlan.ts":
        'import { examOf } from "@studium-autopilot/core";\nexport const e = examOf;',
      "apps/mobile/src/services/connector/badShare.ts": [
        'import type { MailListPage } from "@studium-autopilot/uni";',
        'import { inboxReader } from "../mail";',
        "export const share = (page: MailListPage) => inboxReader(page);",
      ].join("\n"),
      "packages/connector/src/tools/badTool.ts": 'import { mail } from "./mail";\nexport const tools = [mail];',
    });
    expect(
      byFile.get("apps/mobile/src/screens/badScreen.ts")?.filter((c) => c === "sa(screen-boundaries)"),
    ).toHaveLength(3);
    expect(byFile.get("apps/mobile/src/screens/okScreen.ts")).toBeUndefined();
    expect(byFile.get("apps/mobile/src/services/refresh.ts")).toContain("sa(no-mensa-in-refresh)");
    expect(byFile.get("apps/mobile/src/screens/learning/badPlan.ts")).toContain("sa(plan-exam-only)");
    expect(
      byFile.get("apps/mobile/src/services/connector/badShare.ts")?.filter((c) => c === "sa(no-mail-to-assistant)"),
    ).toHaveLength(2);
    expect(byFile.get("packages/connector/src/tools/badTool.ts")).toContain("sa(no-mail-to-assistant)");
  });
});

describe("check-deps lockfile comparison", () => {
  it("ignores section ordering and multi-document pnpm-lock headers while flagging actual lockfile diffs", () => {
    const locked =
      "lockfileVersion: '9.0'\n\npackageManagerDependencies:\n  pnpm: 12.30.1\n---\nlockfileVersion: '9.0'\n\nimporters:\n  .:\n    devDependencies: {}\n\nsettings:\n  autoInstallPeers: true\n";
    const installed =
      "lockfileVersion: '9.0'\r\n\r\nsettings:\r\n  autoInstallPeers: true\r\n\r\nimporters:\r\n  .:\r\n    devDependencies: {}\r\n";
    expect(lockfileMismatch(locked, installed)).toEqual([]);
    expect(lockfileMismatch(locked, installed.replace("true", "false"))).toEqual(["settings"]);
  });
});
