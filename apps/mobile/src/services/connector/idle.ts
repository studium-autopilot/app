/**
 * The connector's work this run started, done: the store's `close` waits for it, after ending a wait for the server's minute
 * (`send.ts#sendWhenSpaced`), so nothing reaches the server or the database after the app closed.
 */
import type { Runtime } from "../runtime";
import { cancelSpaced } from "./common";
import { runningCards } from "./cardPack";
import { runningText } from "./documentText";
import { runningSend } from "./send";

export async function connectorIdle(rt: Runtime): Promise<void> {
  cancelSpaced(rt);
  await Promise.allSettled([
    runningSend(rt),
    runningText(rt),
    runningCards(rt),
    rt.connector.planApplying,
    rt.connector.decksArriving,
  ]);
}
