import { resolve } from "node:path";
import { compileCSharp } from "../apps/desktop/scripts/csharp.mjs";
compileCSharp({ sources: [resolve("probe/recv/Recv.cs")], output: resolve("probe/recv/recv.exe"), winrt: ["Windows.ApplicationModel", "Windows.Foundation", "Windows.Storage"] });
