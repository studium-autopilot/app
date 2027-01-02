/** Builds the program that shows the widgets in Windows' widget board (`src/widgets`), with the two files of Microsoft's it needs beside it. */
import { mkdirSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { compileCSharp } from "./csharp.mjs";
import { WIDGETS_LIBRARY, widgetsLibraryFile } from "./widgetsLibrary.mjs";

const here = dirname(dirname(fileURLToPath(import.meta.url)));
export const WIDGETS_EXE = join(here, "dist", "widgets.exe");

export async function buildWidgets(output = WIDGETS_EXE) {
  const { library, types } = WIDGETS_LIBRARY;
  const beside = (path) => join(dirname(output), basename(path));
  mkdirSync(dirname(output), { recursive: true });
  for (const path of [library, types]) writeFileSync(beside(path), await widgetsLibraryFile(path));
  compileCSharp({
    sources: [join(here, "src", "widgets", "Program.cs")],
    output,
    winrt: ["Windows.Data", "Windows.Foundation"],
    references: [beside(types)],
  });
}
