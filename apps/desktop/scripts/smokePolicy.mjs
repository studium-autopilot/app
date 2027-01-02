/** The page's policy, tried out in the built app: WebAssembly runs (Skia draws the first start), and `eval` doesn't. */
export async function checkPolicy(page, step, fail) {
  // From a timer: what Playwright evaluates itself is exempt from the page's policy.
  const runs = await page.evaluate(
    () =>
      new Promise((done) => {
        setTimeout(async () => {
          const empty = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0]);
          const wasm = await WebAssembly.compile(empty).then(
            () => true,
            () => false,
          );
          try {
            done({ wasm, eval: new Function("return true")() });
          } catch {
            done({ wasm, eval: false });
          }
        });
      }),
  );
  step(`policy ${JSON.stringify(runs)}`);
  if (!runs.wasm || runs.eval) fail("WebAssembly without eval");
}
