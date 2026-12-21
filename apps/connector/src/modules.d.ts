/** The demo's central data, bundled by wrangler as JSON modules; typed loosely, its readers check it. */
declare module "@studium-autopilot/demo/data/central-v1/*.json" {
  const json: unknown;
  export default json;
}

/** Tests read the demo's central data and wrangler.toml as text through Vite's `?raw` suffix. */
declare module "*?raw" {
  const text: string;
  export default text;
}
