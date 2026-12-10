/** Tests import the real-shape feeds as text through Vite's `?raw` suffix; the bytes (CRLF, bare LF) stay as stored. */
declare module "*.ics?raw" {
  const text: string;
  export default text;
}
