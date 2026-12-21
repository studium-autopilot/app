#!/usr/bin/env node
// App Store downloads per day since the launch, from Apple's daily sales reports, with the Sales key "Agent Zahlen":
//
//   node scripts/downloads.mjs          a table per day and the sums
//   node scripts/downloads.mjs --json   only the sums, as one JSON line (oracle's eduVPN message reads them)
//
// A day's report is final once Apple has it, so known days are kept in ~/.studium-autopilot/asc/downloads-days.json and
// asked only once. Apple has a day's report for Germany by 05:00 the next morning, for the Americas by 14:00. The vendor number
// comes from the account's config beside the keys (scripts/asc-api.mjs).
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { APP_ID, ascConfig, ascFetch } from "./asc-api.mjs";
import { errorDetail, readDays, writeDays } from "./downloads-cache.mjs";
import { missingReport, readSummary, totals } from "./downloads-report.mjs";

const VENDOR = ascConfig().vendorNumber;
if (!/^[0-9]+$/.test(VENDOR ?? ""))
  throw new Error("App Store Connect: no vendorNumber (ASC_VENDOR_NUMBER) for the sales reports");
const LAUNCH = "2026-11-11"; // version 1.0.0 was created then; no report can be older
const CACHE = path.join(os.homedir(), ".studium-autopilot", "asc", "downloads-days.json");

const berlinToday = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(new Date());

function datesSince(first, beforeDate) {
  const out = [];
  for (
    let d = new Date(`${first}T12:00:00Z`);
    d.toISOString().slice(0, 10) < beforeDate;
    d.setUTCDate(d.getUTCDate() + 1)
  ) {
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

/** → the day's units per kind, or null while Apple hasn't the report yet. */
async function fetchDay(date) {
  const query = `filter[frequency]=DAILY&filter[reportType]=SALES&filter[reportSubType]=SUMMARY&filter[vendorNumber]=${VENDOR}&filter[reportDate]=${date}&filter[version]=1_1`;
  const response = await ascFetch("GET", `v1/salesReports?${query}`, { key: "sales" });
  const body = Buffer.from(await response.arrayBuffer());
  if (response.ok) return readSummary(zlib.gunzipSync(body).toString("utf8"), APP_ID);
  const detail = response.status === 404 ? errorDetail(body.toString("utf8")) : "";
  const reason = missingReport(detail);
  if (reason === "none") return { new: 0, redownload: 0, update: 0 };
  if (reason === "pending") return null;
  throw new Error(`sales report for ${date}: HTTP ${response.status} ${body.toString("utf8").slice(0, 300)}`);
}

const json = process.argv.includes("--json");
const days = readDays(CACHE);
const wanted = datesSince(LAUNCH, berlinToday());
for (const date of wanted.filter((d) => !days[d])) {
  const day = await fetchDay(date);
  if (day) days[date] = day;
}
writeDays(CACHE, days);

const sum = totals(days, wanted);
if (json) {
  console.log(JSON.stringify(sum));
} else {
  console.log("Tag         neu  erneut  Update");
  for (const date of wanted.filter((d) => days[d] && days[d].new + days[d].redownload + days[d].update > 0)) {
    const d = days[date];
    console.log(
      `${date}  ${String(d.new).padStart(3)}  ${String(d.redownload).padStart(6)}  ${String(d.update).padStart(6)}`,
    );
  }
  console.log(
    `Summe       ${String(sum.new).padStart(3)}  ${String(sum.redownload).padStart(6)}  ${String(sum.update).padStart(6)}`,
  );
  console.log(`bis ${sum.through ?? "–"}${sum.missing.length ? `; noch ohne Bericht: ${sum.missing.join(", ")}` : ""}`);
}
