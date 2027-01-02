/** WebAssembly in the web bundle: Metro turns its import into the address the file is served from. */
declare module "*.wasm" {
  const address: string;
  export default address;
}
