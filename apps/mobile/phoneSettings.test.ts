import { createRequire } from "node:module";
import type { ExpoConfig } from "expo/config";
import { expect, it } from "vitest";
import config from "./app.config";

const PLUGIN = "./plugins/android/withPhoneSettings";
type Mod = (config: unknown) => Promise<{ modResults: unknown }>;
type Plugin = (config: ExpoConfig) => { mods: { android: { manifest: Mod; mainActivity: Mod } } };
const plugin = createRequire(import.meta.url)(`${PLUGIN}.js`) as Plugin;

async function run(modName: "manifest" | "mainActivity", modResults: unknown): Promise<unknown> {
  const bare = { name: config.name, slug: config.slug };
  const modRequest = { platform: "android", modName, projectRoot: ".", nextMod: async (next: unknown) => next };
  return (await plugin(bare).mods.android[modName]({ ...bare, modResults, modRequest })).modResults;
}
const activity = (configChanges: string) => ({
  manifest: {
    application: [
      {
        $: { "android:name": ".MainApplication" },
        activity: [
          {
            $: { "android:name": ".MainActivity", "android:configChanges": configChanges },
            "intent-filter": [
              {
                action: [{ $: { "android:name": "android.intent.action.MAIN" } }],
                category: [{ $: { "android:name": "android.intent.category.LAUNCHER" } }],
              },
            ],
          },
        ],
      },
    ],
  },
});

it("Android's activity stays when the student changes the text size, and keeps what it already handled", async () => {
  expect(config.plugins).toContain(PLUGIN);
  const changed = await run("manifest", activity("keyboard|orientation|uiMode"));
  expect(changed).toEqual(activity("keyboard|orientation|uiMode|fontScale"));
  expect(await run("manifest", changed)).toEqual(activity("keyboard|orientation|uiMode|fontScale"));
});

it("the bar with Android's buttons follows every change of light and dark, written once per prebuild", async () => {
  const written = (await run("mainActivity", {
    language: "kt",
    contents: "class MainActivity : ReactActivity() {\n}\n",
  })) as { contents: string };
  expect(written.contents).toMatch(
    /ReactActivity\(\) \{\n[\s\S]*super\.onConfigurationChanged\(newConfig\)[\s\S]*isAppearanceLightNavigationBars[\s\S]*\n\}\n$/,
  );
  expect(await run("mainActivity", { ...written })).toEqual(written);
});
