/**
 * Production can't serve the demo because the demo isn't in its bundle: no flag, no token, no code path. Built as wrangler builds
 * it (esbuild, ESM, workers conditions), the production entry's inputs hold nothing of `packages/demo`, the connector's demo
 * entry or dev mode; the dev entry's do, so the check can fail. And each entry exports `default` and the class `SyncSpace` alone: workerd reads every named
 * export of the main module as an entrypoint, so a string exported there (`MENSA_USER_AGENT`, 23.11.2026) stops the Worker
 * from starting at all ("Incorrect type for map entry"), which Node never notices.
 */
import { build } from "esbuild";
import { describe, expect, it } from "vitest";

async function bundleOf(entry: string) {
  const result = await build({
    entryPoints: [new globalThis.URL(entry, import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")],
    bundle: true,
    write: false,
    outfile: "worker.js",
    metafile: true,
    format: "esm",
    platform: "neutral",
    mainFields: ["module", "main"],
    conditions: ["workerd", "worker", "browser"],
    loader: { ".json": "json" },
    logLevel: "silent",
  });
  const output = Object.values(result.metafile.outputs).find((out) => out.entryPoint !== undefined);
  return {
    inputs: Object.keys(result.metafile.inputs).map((path) => path.replace(/\\/g, "/")),
    exports: output?.exports ?? [],
  };
}

const DEMO = /packages\/demo\/|packages\/connector\/src\/demo\/|apps\/connector\/src\/(dev|devStore)\.ts/;

describe("the production bundle", () => {
  it("contains no demo code and no dev mode", async () => {
    const { inputs } = await bundleOf("./worker.ts");
    expect(inputs.some((path) => path.includes("packages/connector/src/connector.ts"))).toBe(true);
    expect(inputs.filter((path) => DEMO.test(path))).toEqual([]);
  }, 60_000);

  it("while the dev bundle does", async () => {
    const { inputs } = await bundleOf("./dev.ts");
    expect(inputs.filter((path) => DEMO.test(path)).length).toBeGreaterThan(3);
  }, 60_000);

  it.each(["./worker.ts", "./dev.ts"])(
    "%s exports default and the Durable Object alone, or workerd won't start it",
    async (entry) => {
      expect((await bundleOf(entry)).exports.sort()).toEqual(["SyncSpace", "default"]);
    },
    60_000,
  );
});
