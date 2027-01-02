/**
 * Compiles the Windows app's small C# programs with the compiler every Windows has (.NET Framework 4), which needs no SDK and adds no
 * runtime: a program is a few kilobytes. It knows C# 5.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";

const windows = process.env.SystemRoot ?? "C:\\Windows";
const framework = join(windows, "Microsoft.NET", "Framework64", "v4.0.30319");

/** An assembly of Windows' own assembly cache, in the one version folder it has. */
function cached(name) {
  const folder = join(windows, "Microsoft.NET", "assembly", "GAC_MSIL", name);
  return join(folder, readdirSync(folder)[0], `${name}.dll`);
}

/**
 * Compiles `sources` into `output`, a program without a console window. `winrt` names the parts of Windows' own API it uses
 * (`Windows.UI`), `references` further assemblies by path.
 */
export function compileCSharp({ sources, output, winrt = [], references = [] }) {
  mkdirSync(dirname(output), { recursive: true });
  const all = [
    join(framework, "System.Runtime.WindowsRuntime.dll"),
    cached("System.Runtime"),
    cached("System.Runtime.InteropServices.WindowsRuntime"),
    ...winrt.map((name) => join(windows, "System32", "WinMetadata", `${name}.winmd`)),
    ...references,
  ];
  const options = ["/nologo", "/target:winexe", "/platform:x64", "/optimize+", "/warnaserror+", `/out:${output}`];
  const result = spawnSync(join(framework, "csc.exe"), [...options, ...all.map((path) => `/r:${path}`), ...sources], {
    encoding: "utf8",
  });
  if (result.status !== 0) throw new Error(`csc: ${result.error?.message ?? result.stdout}`);
}
