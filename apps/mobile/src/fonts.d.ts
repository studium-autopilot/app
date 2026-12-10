/** A font in the bundle: Metro turns its import into the asset's number, which `expo-font` loads. */
declare module "*.ttf" {
  const asset: number;
  export default asset;
}
