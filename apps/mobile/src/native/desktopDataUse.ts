/** What the PC's network costs the student. Windows only answers when it is asked, so the answer before counts until the next one. */
import type { Clock } from "@studium-autopilot/core";
import type { AppStoreDeps } from "../services/runtime";
import type { DataUse } from "../services/dataUse";
import type { DesktopBridge } from "./desktopBridge";

/** A long refresh asks again after this: the student may have gone on by a phone's hotspot. */
const ASK_AGAIN_MS = 30_000;

export function desktopDataUse(
  network: DesktopBridge["network"],
  clock: Clock,
): Required<Pick<AppStoreDeps, "dataUse" | "askDataUse">> {
  let last: DataUse = "free";
  let askedAt = Number.NEGATIVE_INFINITY;
  const askDataUse = async () => {
    askedAt = clock.now();
    last = await network.dataUse().catch(() => last);
  };
  return {
    askDataUse,
    dataUse: () => {
      if (clock.now() - askedAt >= ASK_AGAIN_MS) void askDataUse();
      return last;
    },
  };
}
