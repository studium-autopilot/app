#!/usr/bin/env node
/**
 * Whether deploying from the working folder would have wrangler provision a Cloudflare resource: reads the config exactly as
 * `wrangler deploy --env=""` there does (`unstable_readConfig` without `config`: wrangler.json, then wrangler.jsonc, then
 * wrangler.toml, in this folder or the nearest parent that has one, through a `.wrangler/deploy/config.json` redirect; its top
 * level whatever `CLOUDFLARE_ENV` says) and judges it with `refusals` (`resourceRules.ts`, which holds the rule). The deploy must
 * read this folder's wrangler.toml, which is all deploy-phase3.sh compares with the commit and writes the D1 id into.
 * `deploy-phase3.sh` runs it before a real run asks Cloudflare anything (`relay_guard` in phase3-common.sh). Reads no login and
 * asks Cloudflare nothing.
 *   node resource-guard.mjs     exit 0 and no output when the deploy provisions nothing; exit 1 with one line per refusal on stderr;
 *                               exit 2 when wrangler can't read the config; exit 3 when the deploy would read another file
 */
import { resolve } from "node:path";
import { refusals } from "./resourceRules.ts";

process.env.WRANGLER_SEND_METRICS = "false";
const { unstable_readConfig } = await import("wrangler");
let top;
try {
  top = unstable_readConfig({ env: "" }, { useRedirectIfAvailable: true });
} catch (error) {
  console.error(`wrangler can't read the config: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(2);
}
if (top.configPath === undefined || resolve(top.configPath) !== resolve("wrangler.toml")) {
  const redirect =
    top.userConfigPath !== top.configPath
      ? `, redirected from ${top.userConfigPath ?? "no config"} by .wrangler/deploy/config.json`
      : "";
  console.error(
    `wrangler deploy would read ${top.configPath ?? "no config"}${redirect}, not ${resolve("wrangler.toml")}`,
  );
  process.exit(3);
}
const found = refusals(top);
for (const line of found) console.error(line);
process.exit(found.length > 0 ? 1 : 0);
