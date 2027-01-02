// The row of Microsoft's library behind the Windows app's widgets for scripts/licenses.mjs: its terms come from its package, or offline
// from the committed list's texts.
import { WIDGETS_LIBRARY, widgetsLibraryFile } from "../apps/desktop/scripts/widgetsLibrary.mjs";
import { textSource } from "./licenses-known.mjs";

export async function widgetsLibraryEntry(known, offline) {
  const { name, version } = WIDGETS_LIBRARY;
  const text = textSource(known, {
    offline,
    fetch: async () => (await widgetsLibraryFile("license.txt")).toString("utf8"),
    list: "apps/mobile/assets/licenses.json",
  });
  return { name, version, license: "Microsoft Software License Terms", text: await text(name, version) };
}
