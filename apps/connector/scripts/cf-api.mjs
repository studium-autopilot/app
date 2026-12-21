/**
 * Cloudflare's API with the PC's wrangler login, for what wrangler has no command for: `cf-read.mjs` asks (GET only), and
 * `cf-detach.mjs` detaches the custom domain before a rollback deletes the Worker (docs/connector.md › Deploying). The token
 * comes from `wrangler auth token --json`, which renews an expired login and prints JSON to stdout only (never to wrangler's
 * debug log); it stays in this process and is never printed, logged or put on a command line. `CLOUDFLARE_API_BASE_URL` and
 * `CLOUDFLARE_ACCOUNT_ID` work as they do for wrangler.
 */
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const connector = join(dirname(fileURLToPath(import.meta.url)), "..");
const wrangler = join(connector, "..", "..", "node_modules", "wrangler", "bin", "wrangler.js");
const base = (process.env.CLOUDFLARE_API_BASE_URL ?? "https://api.cloudflare.com/client/v4").replace(/\/+$/, "");
let bearer = null;

function token() {
  const env = { ...process.env, WRANGLER_SEND_METRICS: "false" };
  // Not a Pages or CI token from the environment: the OAuth login, as the deploy script uses it.
  for (const name of ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_API_KEY", "CLOUDFLARE_EMAIL"]) delete env[name];
  let answer = null;
  try {
    const out = execFileSync(process.execPath, [wrangler, "auth", "token", "--json"], {
      cwd: connector,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      env,
    });
    answer = JSON.parse(out.slice(out.indexOf("{")));
  } catch {
    // Not the error itself: Node would print the child's stdout with it, and JSON's message quotes the text; either may hold the token.
  }
  if (answer?.type !== "oauth" || typeof answer.token !== "string") {
    console.error("wrangler auth token gave no OAuth token (wrangler login)");
    process.exit(1);
  }
  return answer.token;
}

function parse(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * <method> <path>: the result, or null when Cloudflare's first error has a code in `none` (its "there is none"), or when a
 * DELETE succeeds without a result. Any other answer exits 1 with that error's code and message on stderr.
 */
async function call(method, path, none = []) {
  bearer ??= token();
  const response = await fetch(`${base}${path}`, { method, headers: { authorization: `Bearer ${bearer}` } });
  const text = await response.text();
  const body = parse(text);
  if (response.ok && (body?.success === true || (method === "DELETE" && text === ""))) return body?.result ?? null;
  const error = body?.errors?.[0];
  if (error && none.includes(error.code)) return null;
  console.error(
    `${method} ${path.split("?")[0]}: HTTP ${response.status}${error ? `, ${error.code} ${error.message}` : ""}`,
  );
  process.exit(1);
}

export const get = (path, none) => call("GET", path, none);
export const remove = (path) => call("DELETE", path);

export async function account() {
  if (process.env.CLOUDFLARE_ACCOUNT_ID) return process.env.CLOUDFLARE_ACCOUNT_ID;
  const accounts = await get("/accounts?per_page=50");
  if (accounts.length !== 1) {
    console.error(`the login sees ${accounts.length} accounts: set CLOUDFLARE_ACCOUNT_ID`);
    process.exit(1);
  }
  return accounts[0].id;
}

/** The Workers Custom Domains on <hostname>, as Cloudflare lists them (with their ids). */
export async function customDomains(hostname) {
  return get(`/accounts/${await account()}/workers/domains?hostname=${encodeURIComponent(hostname)}`);
}
