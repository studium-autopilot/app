/** Tests import fixtures as text through Vite's `?raw` suffix, so they need no file system and can be bundled for Hermes. */
declare module "*.html?raw" {
  const text: string;
  export default text;
}
