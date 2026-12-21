#!/usr/bin/env node
/**
 * Step 5's wait for the address (docs/connector.md › Deploying › The address): asks <origin>'s metadata every 5 seconds until it
 * answers as a version that serves HTTPS only (`arrival` in `httpsRules.ts`: its issuer, and HSTS over HTTPS), over a
 * certificate Node's CA store accepts, three times in a row. The zone's proxied wildcard already answers on the hostname with a
 * valid certificate, and versions before 22.11.2026 gave the same issuer without HSTS, so neither a connection nor the issuer
 * alone tells.
 *
 * What it proves: for ten seconds, every answer came from a version that serves HTTPS only. Right after a deploy an edge may
 * still run the version before, and when that one lacks HSTS one good answer let the checks after it meet the old code and stop;
 * three in a row make that unlikely, not impossible (a stop right after a deploy is run again once). It doesn't prove that the
 * version just deployed answers: the version before sends HSTS too since 22.11.2026, so the two answer alike here
 * (docs/connector.md › HTTPS only).
 *
 *   node apps/connector/scripts/address-wait.mjs <origin> <minutes> [<seconds between answers, 5>]
 *
 * Exits 0 after three such answers in a row, 3 at once when the address refuses itself as plain HTTP (403 https_required: the
 * previous version must come back, waiting changes nothing), and 1 when the minutes are up, printing the last answer.
 */
import { ARRIVAL_PATH, arrival } from "./httpsRules.ts";

const IN_A_ROW = 3;
const [origin = "", minutes = "", seconds = "5"] = process.argv.slice(2);
if (!/^https?:\/\/[^/]+$/.test(origin) || !(Number(minutes) > 0) || !(Number(seconds) > 0)) {
  console.error("usage: address-wait.mjs <origin> <minutes> [<seconds between answers>]");
  process.exit(2);
}
const pause = Number(seconds) * 1000;

/** One answer to the metadata path, as `arrival` reads it; no redirect followed. */
const ask = () =>
  fetch(`${origin}${ARRIVAL_PATH}`, { redirect: "manual", signal: AbortSignal.timeout(15_000) }).then(
    async (response) => ({
      status: response.status,
      location: response.headers.get("location"),
      hsts: response.headers.get("strict-transport-security"),
      body: (await response.text().catch(() => "")).slice(0, 65_536),
    }),
    (error) => ({ status: 0, location: null, hsts: null, body: "", error: error.cause?.code ?? error.message }),
  );

const start = Date.now();
const deadline = start + Number(minutes) * 60_000;
let inARow = 0;
for (;;) {
  const state = arrival(origin, await ask());
  if (state.kind === "refused") {
    console.log(`  ${origin} refuses itself as plain HTTP (403 https_required)`);
    process.exit(3);
  }
  // Any other answer starts the count again: one from an edge on older code is what the three must rule out.
  inARow = state.kind === "arrived" ? inARow + 1 : 0;
  if (inARow === IN_A_ROW) {
    console.log(
      `  answers as a version that serves HTTPS only, ${IN_A_ROW} times in a row, after ${Math.round((Date.now() - start) / 1000)} s`,
    );
    process.exit(0);
  }
  if (Date.now() + pause > deadline) {
    console.log(
      `  last answer: ${state.kind === "arrived" ? `as a version that serves HTTPS only, ${inARow} of ${IN_A_ROW} in a row` : state.last}`,
    );
    process.exit(1);
  }
  await new Promise((done) => setTimeout(done, pause));
}
