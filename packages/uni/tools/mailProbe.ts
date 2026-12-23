/**
 * Read-only live check of the mail layer against the university's IMAP and SMTP servers with a student's own login, on a
 * server (oracle), never the app. It logs in to both, reads the inbox's newest five mails and opens the newest one without
 * marking anything read, reads the sender addresses from the sent folder, and asks the SMTP server whether it would take a
 * mail from and to the student's own address (MAIL FROM, RCPT TO), then RSET and QUIT. It never sends a mail: the checks
 * (`mailChecks.ts`) have no DATA command, and this bundle doesn't contain the code that has one.
 *
 * It prints value-free lines only (counts, kinds, size buckets, MIME types, reply codes, address domains): never a subject,
 * a name, an address's local part or a line of a mail. The login state persists in the state directory like the canary's,
 * so a rejected password is never sent again until the credentials change.
 *
 *   node mail-probe.mjs <credentials file with username= and password= lines> <state dir>
 *
 * Bundle first: `pnpm --filter @studium-autopilot/uni run mail-probe:bundle` writes `packages/uni/dist/mail-probe.mjs`.
 */
import { createHash } from "node:crypto";
import { readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { systemClock } from "@studium-autopilot/core";
import { INITIAL_LOGIN_STATE, type LoginState } from "../src/login/policy";
import type { LoginStateStore } from "../src/login/attempt";
import { probeImap, probeSubmission } from "./mailChecks";
import { createNodeMailSockets } from "./nodeMailSockets";

const [credentialsPath = "", stateDir = ""] = process.argv.slice(2);
if (!credentialsPath || !stateDir) throw new Error("usage: mail-probe <credentials file> <state dir>");

const fields = new Map(
  (await readFile(credentialsPath, "utf8"))
    .split(/\r?\n/)
    .filter((line) => line.includes("="))
    .map((line) => [line.slice(0, line.indexOf("=")).trim(), line.slice(line.indexOf("=") + 1)] as const),
);
const username = fields.get("username")?.trim() ?? "";
const password = fields.get("password") ?? "";

// The login state belongs to these credentials: new ones start over, as when the student enters them again in the app.
const credentialHash = createHash("sha256").update(`${username}\n${password}`).digest("hex");
const statePath = join(stateDir, "mail-state.json");
const saved = await readFile(statePath, "utf8")
  .then((text) => JSON.parse(text) as { credentials: string; login: LoginState })
  .catch(() => null);
let loginState: LoginState = saved?.credentials === credentialHash ? saved.login : INITIAL_LOGIN_STATE;
const store: LoginStateStore = {
  load: async () => loginState,
  save: async (state) => {
    loginState = state;
    await writeFile(`${statePath}.tmp`, `${JSON.stringify({ credentials: credentialHash, login: state }, null, 2)}\n`);
    await rename(`${statePath}.tmp`, statePath);
  },
};

const deps = {
  sockets: createNodeMailSockets(),
  credentials: { username, readPassword: async () => password || null },
  store,
  clock: systemClock,
  sleep: (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
  report: (line: string) => console.log(line),
};
const sender = await probeImap(deps);
await probeSubmission(deps, sender);
