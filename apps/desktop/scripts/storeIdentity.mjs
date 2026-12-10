/**
 * The Store package's identity from Partner Center (docs/desktop.md › Microsoft Store package): Philip's app › Product management
 * › Product identity, copied exactly (case and spaces matter). The values are public, every installed package carries them.
 * `store.test.mjs` checks their shape and that they belong together.
 */
export const STORE_IDENTITY = {
  /** `Package/Identity/Name`. */
  identityName: "StudiumAutopilot.StudiumAutopilot",
  /** `Package/Identity/Publisher`, `CN=` and a GUID. */
  publisher: "CN=CE8EA763-1125-48CD-B0EC-B41FA437F691",
  /** `Package/Properties/PublisherDisplayName`, the name on the Store page. */
  publisherDisplayName: "Studium Autopilot",
  /** `Package Family Name (PFN)`: the identity name, `_` and an id Windows derives from the publisher. */
  packageFamilyName: "StudiumAutopilot.StudiumAutopilot_w6p3g8pgpkyt6",
  /** `Store ID`, twelve letters and digits starting with 9. */
  storeId: "9N57V0SJNNWD",
  /** The product name reserved in Partner Center (research step 7), shown as the app's name in Windows. */
  reservedName: "Studium Autopilot",
};
