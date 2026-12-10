/** Tests import the central data snapshot as text through Vite's `?raw` suffix, so they need no file system. */
declare module "*.json?raw" {
  const text: string;
  export default text;
}
