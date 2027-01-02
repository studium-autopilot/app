/**
 * Trial only, never for main: the demo's invented university in place of the network, for a run of the sign-in on a simulator. It
 * takes two invented accounts, each with its own word, and turns any other pair away, so a mixed-up pair shows as refused.
 */
import type { Clock } from "@studium-autopilot/core";
import { createDemoTransport } from "@studium-autopilot/demo";
import { hostOf, type Transport } from "@studium-autopilot/uni";

const ACCOUNTS: Readonly<Record<string, string>> = { demo1: "eins", demo2: "zwei" };

export function trialUniversity(clock: Clock, writeBytes: (path: string, bytes: Uint8Array) => Promise<void>): Transport {
  const university = createDemoTransport({ clock, writeFile: writeBytes });
  return {
    async text(request) {
      const form = new URLSearchParams(request.body ?? "");
      const user = form.get("j_username") ?? form.get("asdf");
      const word = form.get("j_password") ?? form.get("fdsa");
      const own = user !== null && ACCOUNTS[user] === word;
      // The second account's check takes a while, and so does Alma: time to do something else meanwhile.
      const late = form.get("j_username") === "demo2" ? 9000 : hostOf(request.url).startsWith("alma") ? 1200 : 60;
      await new Promise((done) => setTimeout(done, late));
      const body = own ? (request.body ?? "").replace(/\b(j_username|asdf)=demo\d/, "$1=demo") : request.body;
      return university.text({ ...request, body });
    },
    download: (request) => university.download(request),
    clearCookies: (hosts) => university.clearCookies(hosts),
  };
}
