/**
 * The engine probe: does Hermes on iOS run what the packages lean on but hermesc can't check when it compiles them?
 * String.prototype.normalize (NFC, NFD, NFKC; guarded with `typeof` in core's text helpers and the password check, unguarded in
 * the app's document search) and `\p{…}` / `\u{…}` with the u flag built at run time by `new RegExp` (hermesc checks literals).
 * Every line reads "ok" on Node and in the web harness; a line that reads otherwise in the simulator is the finding. The result
 * belongs in docs/.
 *
 * A one-off for one screenshot build, never part of the app: `.github/workflows/sim-shots.yml` with `engine_probe` copies this file
 * to apps/mobile/app/debug-engine.tsx and shoots /debug-engine. On the Mac: copy it there, run
 * `scripts/mac-sim-run.sh --demo --routes engine=/debug-engine --devices "iPhone 18 Pro" --appearance light`, delete the copy.
 * A copy that stays shows the probe only in simulator screenshot builds, like the app's debug routes, and `npm run lint` refuses
 * to let one be committed (scripts/check-macos-runner.mjs).
 */
import { hasInvisible, nfc, nfkc, stripInvisible } from "@studium-autopilot/core";
import { Redirect } from "expo-router";
import type { ComponentType } from "react";
import { ScrollView, Text } from "react-native";

type Check = [name: string, run: () => unknown, expected: unknown];

// Function declarations only, outside the guard at the end: Metro drops an unused one from a bundle, but keeps an unused const.
function letters(pattern: string, text: string): boolean {
  return new RegExp(pattern, "u").test(text);
}

function checks(): Check[] {
  return [
    ["normalize exists", () => typeof "".normalize, "function"],
    ["NFC e+U+0301 → é", () => "é".normalize("NFC"), "é"],
    ["NFD é → e+U+0301", () => "é".normalize("NFD"), "é"],
    ["NFKC ﬁ ² Ａ → fi2A", () => "ﬁ²Ａ".normalize("NFKC"), "fi2A"],
    ["core nfc, nfkc", () => nfc("é") + nfkc("Ａ"), "éA"],
    ["RegExp \\p{L}", () => [letters("^\\p{L}+$", "Ärger"), letters("^\\p{L}+$", "Ärger2")].join(), "true,false"],
    ["RegExp \\p{Lu} \\p{Ll} \\p{M} \\p{N}", () => [letters("^\\p{Lu}\\p{Ll}+$", "Österreich"), letters("\\p{M}", "é"), letters("^\\p{N}$", "²")].join(), "true,true,true"],
    ["RegExp \\u{…} range", () => [letters("^[\\u{1f600}-\\u{1f64f}]$", "\u{1f603}"), letters("^[\\u{1f600}-\\u{1f64f}]$", "\u{1f680}")].join(), "true,false"],
    ["core stripInvisible, hasInvisible", () => [stripInvisible("a​b\u{e0041}c"), hasInvisible("\u{e0041}"), hasInvisible("abc")].join(), "abc,true,false"],
  ];
}

function outcome([name, run, expected]: Check): string {
  try {
    const got = run();
    return got === expected ? `ok     ${name}` : `FAILED ${name}: got ${JSON.stringify(got)}`;
  } catch (error) {
    return `THREW  ${name}: ${String(error)}`;
  }
}

type Hermes = { getRuntimeProperties?: () => Record<string, string | undefined> };

function engine(): string {
  const hermes = (globalThis as { HermesInternal?: Hermes }).HermesInternal;
  const version = hermes?.getRuntimeProperties?.()["OSS Release Version"] ?? "version unknown";
  return `${hermes ? `Hermes ${version}` : "not Hermes"}, Intl ${typeof Intl}`;
}

function EngineProbe() {
  const lines = [engine(), ...checks().map(outcome)];
  const failed = lines.filter((line) => !line.startsWith("ok")).length - 1;
  return (
    <ScrollView style={{ backgroundColor: "#ffffff" }} contentContainerStyle={{ padding: 20, paddingTop: 80 }}>
      <Text style={{ color: "#000000", fontSize: 20, marginBottom: 16 }}>{failed === 0 ? "Engine probe: all ok" : `Engine probe: ${failed} not ok`}</Text>
      {lines.map((line) => (
        <Text key={line} style={{ color: "#000000", fontFamily: "Menlo", fontSize: 14, marginBottom: 8 }}>
          {line}
        </Text>
      ))}
    </ScrollView>
  );
}

// EXPO_PUBLIC_SA_DEBUG=1 marks a simulator screenshot build (scripts/mac-build-sim.sh); in every other build the route opens Heute.
const Screen: ComponentType = process.env.EXPO_PUBLIC_SA_DEBUG === "1" ? EngineProbe : () => <Redirect href="/" />;

export default Screen;
