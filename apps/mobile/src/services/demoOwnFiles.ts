/**
 * The real-size demo's own files (docs/demo.md › Real size; web harness only): written once into their module's folder, where the
 * module page's "Eigene Dateien" finds them like files a student put there. Nothing in every other demo.
 */
import { demoOwnFiles } from "@studium-autopilot/demo";
import { ownFilePath } from "@studium-autopilot/uni";
import type { Runtime } from "./runtime";

export async function writeDemoOwnFiles(rt: Runtime): Promise<void> {
  const files = demoOwnFiles(rt.deps.demoVariant);
  const { files: fs } = rt.deps;
  const tops = new Map<string, string>();
  for (const [index, file] of files.entries()) {
    let top = tops.get(file.moduleCode);
    if (top === undefined) {
      // Where an added file would go: the module's folder.
      const probe = await ownFilePath(
        { store: rt.documentStore, fs, catalog: rt.catalog },
        file.moduleCode,
        "probe.txt",
      );
      top = probe.slice(0, probe.lastIndexOf("/"));
      tops.set(file.moduleCode, top);
    }
    const dir = file.folder ? `${top}/${file.folder}` : top;
    const from = `tmp/demo-own/${index}`;
    // A few bytes: the page lists the files, and nothing in the web harness opens them.
    await fs.writeBytes(from, new Uint8Array([35, 32, 100, 101, 109, 111, 10]));
    await fs.mkdir(dir);
    await fs.move(from, `${dir}/${file.name}`);
  }
}
