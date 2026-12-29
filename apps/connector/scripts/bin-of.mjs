/**
 * Prints the file a package's command runs: `node bin-of.mjs wrangler`. Through its package.json, the one path both packages the
 * deploy starts export: wrangler and vitest refuse `require.resolve("wrangler/bin/wrangler.js")`.
 */
import { createRequire } from "node:module";
import { join } from "node:path";

const require = createRequire(import.meta.url);
const name = process.argv[2];
const manifest = require.resolve(`${name}/package.json`);
console.log(join(manifest, "..", require(manifest).bin[name]));
