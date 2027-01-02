/** An image in the bundle: Metro turns its import into the asset's number, which `<Image source>` takes. */
declare module "*.png" {
  const asset: number;
  export default asset;
}

declare module "*.jpg" {
  const asset: number;
  export default asset;
}
