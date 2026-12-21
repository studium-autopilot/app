#!/usr/bin/env node
/**
 * Step 5's proof that the connector serves only HTTPS at its address (docs/connector.md › HTTPS only): the requests of
 * `httpsRules.ts` to each address given, judged by its rules. Prints one JSON object (statuses, Locations, HSTS values; every
 * value sent is invented) and exits 1 when an answer is wrong or none came.
 *
 *   node apps/connector/scripts/https-check.mjs <host> --canonical <base> [--http <base>]... [--other-https <base>]...
 *        [--self-signed] [--wait <seconds>]
 *
 * <host> is the name the Worker must give itself (issuer, Location); a base is where the requests go. In a real run those are
 * the live addresses. The dry run sends them to local `wrangler dev`s that hand the Worker <host> (`--local-upstream`) over
 * HTTP or, with `--local-protocol https`, over HTTPS with wrangler's own certificate: --self-signed accepts that, for 127.0.0.1
 * only. --wait retries a refused connection for that long, while those start.
 */
import { request as plain } from "node:http";
import { request as secure } from "node:https";
import { judge, probes } from "./httpsRules.ts";

const args = process.argv.slice(2);
const host = args.shift() ?? "";
const bases = [];
let selfSigned = false;
let wait = 0;
while (args.length > 0) {
  const option = args.shift();
  if (option === "--self-signed") selfSigned = true;
  else if (option === "--wait") wait = Number(args.shift());
  else if (["--canonical", "--http", "--other-https"].includes(option ?? ""))
    bases.push({ role: option.slice(2), base: (args.shift() ?? "").replace(/\/+$/, "") });
  else bases.length = 0;
}
if (!/^[a-z0-9.-]+$/.test(host) || bases.length === 0 || !bases.some((b) => b.role === "canonical") || !(wait >= 0)) {
  console.error(
    "usage: https-check.mjs <host> --canonical <base> [--http <base>]... [--other-https <base>]... [--self-signed] [--wait <seconds>]",
  );
  process.exit(2);
}
if (selfSigned && !bases.every(({ base }) => new URL(base).hostname === "127.0.0.1")) {
  console.error("--self-signed is for the dry run's local Workers on 127.0.0.1 only");
  process.exit(2);
}

/** One request, no redirect followed; the answer or the error. */
const send = (base, probe) =>
  new Promise((resolve) => {
    const url = new URL(`${base}${probe.path}`);
    const options = {
      method: probe.method,
      headers: probe.headers,
      timeout: 15_000,
      ...(url.protocol === "https:" ? { rejectUnauthorized: !selfSigned } : {}),
    };
    const request = (url.protocol === "https:" ? secure : plain)(url, options, (response) => {
      let body = "";
      response.setEncoding("utf8").on("data", (chunk) => (body = (body + chunk).slice(0, 65_536)));
      response.on("end", () =>
        resolve({
          status: response.statusCode ?? 0,
          location: response.headers.location ?? null,
          hsts: response.headers["strict-transport-security"] ?? null,
          body,
        }),
      );
    });
    request.on("timeout", () => request.destroy(new Error("timeout")));
    request.on("error", (error) =>
      resolve({ status: 0, location: null, hsts: null, body: "", error: error.code ?? error.message }),
    );
    request.end(probe.body);
  });

const until = Date.now() + wait * 1000;
const report = { host, answers: [], problems: [] };
for (const { role, base } of bases) {
  for (const probe of probes(role)) {
    let answer = await send(base, probe);
    while (answer.error === "ECONNREFUSED" && Date.now() < until) {
      await new Promise((done) => setTimeout(done, 1000));
      answer = await send(base, probe);
    }
    report.answers.push({
      role,
      base,
      method: probe.method,
      path: probe.path.split("?")[0],
      status: answer.status,
      location: answer.location,
      hsts: answer.hsts,
      ...(answer.error ? { error: answer.error } : {}),
    });
    const problem = judge(host, role, probe, answer);
    if (problem !== null) report.problems.push(`${base}: ${problem}`);
  }
}
console.log(JSON.stringify(report, null, 2));
process.exit(report.problems.length === 0 ? 0 : 1);
