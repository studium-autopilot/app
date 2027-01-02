/** What the PC's network costs the student, as Windows says it (`src/reminders/Network.cs`). */
import { dirname, join } from "node:path";
import { DESKTOP_DATA_USES, type DesktopDataUse } from "@studium-autopilot/bridge";
import { runHelper } from "./helper";

/** `run`: the program beside the app that can ask Windows; only the Store package has one, and without it nothing can tell. */
export const networkDataUse =
  (run: ((command: string, input: string) => Promise<string>) | null) => async (): Promise<DesktopDataUse> => {
    const said = await run?.("network", "").catch(() => null);
    return DESKTOP_DATA_USES.find((use) => use === said) ?? "free";
  };

export const askNetwork = networkDataUse(
  process.windowsStore ? runHelper(join(dirname(process.execPath), "reminders.exe")) : null,
);
