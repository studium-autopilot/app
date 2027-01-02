/** `plugins/android/withNewestLink.js`: the activity keeps the newest link, which React Native asks it for once the app has loaded. */
import { createRequire } from "node:module";
import { expect, it } from "vitest";
import config from "./app.config";

const require = createRequire(import.meta.url);
const PLUGIN = "./plugins/android/withNewestLink";

type MainActivity = { language: string; contents: string };
const withNewestLink = require(PLUGIN) as (config: unknown) => {
  mods: { android: { mainActivity: (config: unknown) => Promise<{ modResults: MainActivity }> } };
};

const written = async (contents: string) => {
  const { mods } = withNewestLink({ name: config.name, slug: config.slug });
  const modRequest = { platform: "android", modName: "mainActivity", nextMod: async (next: unknown) => next };
  return (await mods.android.mainActivity({ ...config, modRequest, modResults: { language: "kt", contents } }))
    .modResults.contents;
};

it("sets the newest link as the activity's before Expo sees it, once per prebuild, and refuses an activity it doesn't know", async () => {
  expect(config.plugins).toContain(PLUGIN);
  const once = await written(
    "class MainActivity : ReactActivity() {\n  override fun onCreate(savedInstanceState: Bundle?) {\n  }\n}\n",
  );
  expect(once).toMatch(
    /^class MainActivity : ReactActivity\(\) \{[^}]*onNewIntent\([^}]*setIntent\(intent\)\s+super\.onNewIntent\(intent\)\s+\}/,
  );
  expect(await written(once)).toBe(once);
  await expect(written("class MainActivity : OtherActivity()\n")).rejects.toThrow("withNewestLink.js");
});
