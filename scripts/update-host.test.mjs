import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// update-host.py runs on oracle with python3; on this PC the launcher is `python`.
const python = ["python3", "python"].find((name) => spawnSync(name, ["--version"]).status === 0);
const host = fileURLToPath(new URL("update-host.py", import.meta.url));
const root = mkdtempSync(join(tmpdir(), "sa-update-host-"));
const ID = "aaaaaaaa-0000-4000-8000-000000000000";

// The server on a free port, as its main() would run it but with port 0, printing the port it got.
const START = `
import importlib.util, sys, threading, http.server, pathlib
spec = importlib.util.spec_from_file_location("host", sys.argv[1])
host = importlib.util.module_from_spec(spec)
spec.loader.exec_module(host)
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), host.handler_for(pathlib.Path(sys.argv[2]).resolve()))
print(server.server_address[1], flush=True)
server.serve_forever()
`;

let child;
let base = "";
beforeAll(async () => {
  if (!python) return;
  const runtime = join(root, "runtime-6");
  mkdirSync(join(runtime, ID, "bundles"), { recursive: true });
  writeFileSync(join(runtime, ID, "manifest.json"), JSON.stringify({ id: ID }));
  writeFileSync(join(runtime, ID, "manifest.json.sig"), 'sig="x", keyid="main", alg="rsa-v1_5-sha256"\n');
  writeFileSync(join(runtime, ID, "bundles", "ios.hbc"), "bundle");
  try {
    symlinkSync(`${ID}/manifest.json`, join(runtime, "manifest.json"));
  } catch {
    // Windows without the right to make symlinks: the runtime manifest is a copy then
    writeFileSync(join(runtime, "manifest.json"), JSON.stringify({ id: ID }));
    writeFileSync(join(runtime, "manifest.json.sig"), 'sig="x", keyid="main", alg="rsa-v1_5-sha256"\n');
  }
  // An update whose signature is missing: the manifest must not be answered with a 200 and no header.
  mkdirSync(join(root, "runtime-7", "b"), { recursive: true });
  writeFileSync(join(root, "runtime-7", "manifest.json"), "{}");
  child = spawn(python, ["-I", "-B", "-c", START, host, root]);
  base = await new Promise((resolve, reject) => {
    child.stdout.once("data", (data) => resolve(`http://127.0.0.1:${String(data).trim()}`));
    child.once("error", reject);
  });
});
afterAll(() => {
  child?.kill();
  rmSync(root, { recursive: true, force: true });
});

describe.skipIf(!python)("update-host.py", () => {
  it("serves the runtime's manifest with its signature, by GET and HEAD, under /updates too", async () => {
    for (const path of ["/runtime-6/manifest.json", "/updates/runtime-6/manifest.json"]) {
      const answer = await fetch(base + path);
      expect(answer.status).toBe(200);
      expect(answer.headers.get("expo-signature")).toBe('sig="x", keyid="main", alg="rsa-v1_5-sha256"');
      expect(await answer.json()).toEqual({ id: ID });
    }
    const head = await fetch(`${base}/runtime-6/manifest.json`, { method: "HEAD" });
    expect(head.status).toBe(200);
    expect(head.headers.get("content-length")).toBe(String(JSON.stringify({ id: ID }).length));
    expect(await (await fetch(`${base}/runtime-6/${ID}/bundles/ios.hbc`)).text()).toBe("bundle");
  });

  it("serves no update's own manifest, no signature file and nothing outside the folder", async () => {
    for (const path of [`/runtime-6/${ID}/manifest.json`, `/runtime-6/${ID}/manifest.json.sig`, "/runtime-6/../../etc/passwd", "/runtime-6/"]) {
      expect((await fetch(base + path)).status, path).toBe(404);
    }
  });

  it("answers 404, not a manifest without its signature, when the .sig is missing", async () => {
    const answer = await fetch(`${base}/runtime-7/manifest.json`);
    expect(answer.status).toBe(404);
    expect(answer.headers.get("expo-protocol-version")).toBeNull();
  });
});
