/** The demo's central data, bundled by wrangler as JSON modules; typed loosely, its readers check it. */
declare module "@studium-autopilot/demo/data/central-v1/*" {
  const json: unknown;
  export default json;
}

/** Tests read wrangler.toml as text through Vite's `?raw` suffix. */
declare module "*?raw" {
  const text: string;
  export default text;
}
