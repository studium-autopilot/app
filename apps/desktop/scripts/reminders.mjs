/** Builds the program that hands the reminders to Windows (`src/reminders`), for the Store package and for its own check. */
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { compileCSharp } from "./csharp.mjs";

const here = dirname(dirname(fileURLToPath(import.meta.url)));
export const REMINDERS_EXE = join(here, "dist", "reminders.exe");

export const buildReminders = (output = REMINDERS_EXE) =>
  compileCSharp({
    sources: ["Program.cs", "Plan.cs", "Presence.cs", "Refresh.cs", "Network.cs", "Share.cs"].map((file) =>
      join(here, "src", "reminders", file),
    ),
    output,
    winrt: [
      "Windows.ApplicationModel",
      "Windows.Data",
      "Windows.Foundation",
      "Windows.Networking",
      "Windows.Storage",
      "Windows.UI",
    ],
  });
