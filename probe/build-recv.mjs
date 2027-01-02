import { compileCSharp } from "../apps/desktop/scripts/csharp.mjs";
compileCSharp({ sources: ["probe/recv/Recv.cs"], output: "probe/recv/recv.exe", winrt: ["Windows.ApplicationModel", "Windows.Foundation", "Windows.Storage"] });
