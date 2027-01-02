import { readdirSync } from "node:fs";
import { join } from "node:path";

const WORKER = /^groundWorker-[0-9a-f]+\.js$/;

/**
 * The policies, tried out in the built app: the page runs neither WebAssembly nor `eval`, and the export has exactly one file with
 * the other policy, the worker that draws the first start (`src/main/protocol.ts`). A new name for it would leave it without.
 */
export async function checkPolicy(page, web, step, fail) {
  const folder = "_expo/static/js/web";
  const [worker, ...others] = readdirSync(join(web, folder)).filter((name) => WORKER.test(name));
  if (!worker || others.length > 0) fail("one file that draws the first start");
  const runs = await page.evaluate(
    (address) =>
      // From a timer: what Playwright evaluates itself is exempt from the page's policy.
      new Promise((done) => {
        setTimeout(async () => {
          const empty = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0]);
          const wasm = await WebAssembly.compile(empty).then(
            () => true,
            () => false,
          );
          const policy = (await fetch(address)).headers.get("content-security-policy");
          try {
            done({ wasm, policy, eval: new Function("return true")() });
          } catch {
            done({ wasm, policy, eval: false });
          }
        });
      }),
    `/${folder}/${worker}`,
  );
  step(`policy ${JSON.stringify(runs)}`);
  if (runs.wasm || runs.eval || !/^default-src 'none'; script-src 'self' 'wasm-unsafe-eval'/.test(runs.policy ?? ""))
    fail("WebAssembly only in the worker that draws the first start");
}
