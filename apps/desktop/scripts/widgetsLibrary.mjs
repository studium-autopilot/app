/** The library of Microsoft's that `widgets.exe` calls, from NuGet, pinned by its hash. A new version also needs a new Lizenzen list (`scripts/licenses.mjs`). */
import { createHash } from "node:crypto";
import { inflateRawSync } from "node:zlib";
import { zipEntries } from "../../../scripts/android-release.mjs";

export const WIDGETS_LIBRARY = {
  name: "Microsoft.WindowsAppSDK.Widgets",
  version: "2.7.2",
  sha256: "ddffb412c45f0b42005ca181167b12ec9a60e02f9fe6cbbed36a93e08abd9b0f",
  library: "runtimes-framework/win-x64/native/Microsoft.Windows.Widgets.dll",
  /** Its types: for the compiler, and for Windows, which carries the board's calls to `widgets.exe` by them. */
  types: "metadata/Microsoft.Windows.Widgets.winmd",
};

/** One file of its package. */
export async function widgetsLibraryFile(path) {
  const { name, version, sha256 } = WIDGETS_LIBRARY;
  const id = name.toLowerCase();
  const response = await fetch(`https://api.nuget.org/v3-flatcontainer/${id}/${version}/${id}.${version}.nupkg`);
  if (!response.ok) throw new Error(`${name} ${version}: NuGet answered ${response.status}`);
  const zip = Buffer.from(await response.arrayBuffer());
  const found = createHash("sha256").update(zip).digest("hex");
  if (found !== sha256) throw new Error(`${name} ${version}: sha256 ${found}, not ${sha256}`);
  const entry = zipEntries(zip).find((one) => one.name === path);
  if (!entry) throw new Error(`${name} ${version}: no ${path} in it`);
  return entry.method === 0 ? entry.data() : inflateRawSync(entry.data());
}
