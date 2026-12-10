/** Tests import the demo's central data as text through Vite's `?raw` suffix, so they need no file system. */
declare module "*.json?raw" {
  const text: string;
  export default text;
}
/** Tests import Android key attestation chains as PEM text through Vite's `?raw` suffix. */
declare module "*.pem?raw" {
  const text: string;
  export default text;
}
