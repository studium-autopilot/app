// The rows of Skia for scripts/licenses.mjs: the library behind @shopify/react-native-skia, prebuilt for iPhone, iPad and Android
// (the packages react-native-skia-*), and the parts built into it. Parts the list has already (FreeType, libjpeg-turbo, zlib)
// aren't here. Versions are those Skia's DEPS pins at this milestone: check them when react-native-skia-* changes its version.
// `text`: a path on GitHub, `file`: one in this repo.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";

const MILESTONE = "chrome/m154";
/** The Apache licence names no copyright holder: Wuffs's copy is Piex's text too, which has no repository on GitHub. */
const APACHE = "google/wuffs-mirror-release-c/e3f919ccfe3ef542cfc983a82146070258fb57f8/LICENSE";

const SKIA = [
  { name: "Skia", version: "154", license: "BSD-3-Clause", text: `google/skia/${MILESTONE}/LICENSE` },
  { name: "skcms", version: "", license: "BSD-3-Clause", text: `google/skia/${MILESTONE}/modules/skcms/LICENSE` },
  {
    name: "Adobe DNG SDK",
    version: "",
    license: "LicenseRef-Adobe-DNG-SDK",
    file: "scripts/licenses/dng-sdk.txt",
  },
  { name: "cpu-features", version: "", license: "BSD-2-Clause", file: "scripts/licenses/cpu-features.txt" },
  {
    name: "Expat",
    version: "",
    license: "MIT",
    text: "libexpat/libexpat/6154446fccefbf3ca644894f598969113b0c7bcd/COPYING",
  },
  {
    name: "HarfBuzz",
    version: "",
    license: "MIT-Modern-Variant",
    text: "harfbuzz/harfbuzz/9cb1fee51069b206effb4736e443b038d230789d/COPYING",
  },
  { name: "ICU", version: "78.2", license: "Unicode-3.0", text: "unicode-org/icu/release-78.2/LICENSE" },
  {
    name: "libgrapheme",
    version: "",
    license: "ISC",
    text: "FRIGN/libgrapheme/c0cab63c5300fa12284194fbef57aa2ed62a94c0/LICENSE",
  },
  {
    name: "libpng",
    version: "",
    license: "libpng-2.0",
    text: "pnggroup/libpng/d5515b5b8be3901aac04e5bd8bd5c89f287bcd33/LICENSE",
  },
  {
    name: "libwebp",
    version: "",
    license: "BSD-3-Clause",
    text: "webmproject/libwebp/845d5476a866141ba35ac133f856fa62f0b7445f/COPYING",
  },
  { name: "Piex", version: "", license: "Apache-2.0", text: APACHE },
  { name: "Wuffs", version: "", license: "Apache-2.0", text: APACHE },
];

/** Skia and its parts, in both phone apps' libraries; `textFor` as in scripts/licenses.mjs. */
export async function skiaEntries(root, textFor) {
  const entries = [];
  for (const { name, version, license, text, file } of SKIA) {
    const found = file ? readFileSync(join(root, file), "utf8") : await textFor(name, version, text);
    if (!found) throw new Error(`${name}: no licence text at ${text}`);
    entries.push({ name, version, license, text: found });
  }
  return entries;
}

/** What only the Windows app ships of it: the npm package with Skia as WebAssembly, and Brotli, which only that build has. */
export async function canvasKitEntries(require, textFor) {
  const dir = dirname(require.resolve("canvaskit-wasm/package.json"));
  const { name, version, license } = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  const brotli = await textFor("Brotli", "", "google/brotli/6d03dfbedda1615c4cba1211f8d81735575209c8/LICENSE");
  if (!brotli) throw new Error("Brotli: no licence text on GitHub");
  return [
    { name, version, license, text: readFileSync(join(dir, "LICENSE"), "utf8") },
    { name: "Brotli", version: "", license: "MIT", text: brotli },
  ];
}
