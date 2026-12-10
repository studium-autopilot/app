#!/usr/bin/env node
// One App Store Connect API request with the agent's key (docs/device-setup.md › TestFlight (Philip only)), printed as JSON:
//
//   node scripts/asc.mjs GET  v1/apps/6833452900/betaGroups
//   node scripts/asc.mjs POST v1/betaGroups/<id>/relationships/builds '{"data":[{"type":"builds","id":"<build>"}]}'
//
// The path goes without its leading slash: Git Bash turns an argument starting with "/" into a Windows path. A body starting
// with "@" is read from that file.
import fs from "node:fs";
import { ascRequest } from "./asc-api.mjs";

const [method, route, body] = process.argv.slice(2);
if (!method || !route) {
  console.error("usage: node scripts/asc.mjs <METHOD> <v1/...> [json | @file]");
  process.exit(2);
}
const data = body?.startsWith("@") ? fs.readFileSync(body.slice(1), "utf8") : body;
const { status, ok, json } = await ascRequest(method, route, data);
console.log(`HTTP ${status}`);
if (json !== undefined) console.log(JSON.stringify(json, null, 1));
if (!ok) process.exit(1);
