/**
 * Setting the mirror up and taking it down: "Verbindung prüfen" writes, reads and deletes a probe
 * file; switching on stores the address and user name, the password in the Keychain and the consent, and only after a check that
 * worked; "Auf dem Server löschen" deletes `studium-autopilot/` there and switches off; "Server entfernen" forgets everything.
 */
import { readManifest } from "@studium-autopilot/uni";
import { mirrorHttp, parseMirrorAddress, basicAuthorization, type MirrorHttp } from "../../native/mirrorHttp";
import { randomId } from "../randomId";
import { setDevice, type Runtime } from "../runtime";
import { problemOf, type AnswerProblem } from "./answers";
import { mirrorKeychain } from "./keychain";
import { serverHttp, stopMirrorPush, storedHttp } from "./push";
import { FRESH_SERVER, NO_MIRROR, type MirrorProblem, type MirrorValues } from "./values";

export interface MirrorLogin {
  address: string;
  user: string;
  password: string;
}

/** What a check found: `ok`, the address the parser refused or the student didn't confirm, a problem, or another device's manifest there (`other-device`). */
export type MirrorCheck = "ok" | "address" | "declined" | "no-password" | Exclude<MirrorProblem, "app">;

const PROBE_TEXT = "Studium Autopilot: Verbindung geprüft";

const save = (rt: Runtime, values: Partial<MirrorValues>) =>
  setDevice(rt, "mirror", { ...rt.device.mirror, ...values });

/** Demo mode reaches no server of the student's: its documents are invented (the stand-in server of the harness aside). */
const inDemo = (rt: Runtime) => rt.device.demo && !rt.deps.mirror?.standIn;

/** The probe: the folder (made if missing), a file written, read back and deleted; then whose manifest is there. */
async function probe(
  rt: Runtime,
  http: MirrorHttp,
  writer: string | null,
): Promise<"ok" | "other-device" | AnswerProblem> {
  const made = problemOf(await http({ method: "MKCOL", path: "" }), [201, 405]);
  if (made) return made;
  const path = `probe-${randomId(rt.deps.random, 12)}.txt`;
  const wrote = problemOf(
    await http({ method: "PUT", path, body: PROBE_TEXT, contentType: "text/plain; charset=utf-8" }),
    [200, 201, 204],
  );
  if (wrote) return wrote;
  const read = await http({ method: "GET", path });
  const removed = await http({ method: "DELETE", path });
  const readProblem = problemOf(read, [200]);
  if (readProblem) return readProblem;
  if (read?.body !== PROBE_TEXT) return "server";
  const removeProblem = problemOf(removed, [200, 204, 404]);
  if (removeProblem) return removeProblem;
  const manifest = await http({ method: "GET", path: "manifest.json" });
  const other = manifest?.status === 200 ? readManifest(manifest.body) : null;
  return other === "newer" || (other && other.writer !== writer) ? "other-device" : "ok";
}

/** Only for HTTP with the typed password, before anything is stored. */
function typedHttp(rt: Runtime, login: MirrorLogin): MirrorHttp | null {
  const address = parseMirrorAddress(login.address);
  const send = rt.deps.mirror?.fetch;
  if (address === null || !send) return null;
  const header = basicAuthorization(login.user, login.password);
  return mirrorHttp(address, async () => header, send);
}

const agreed = async (rt: Runtime, address: string) => (await rt.deps.mirror?.confirm?.(address)) ?? true;

/** "Verbindung prüfen" in the sheet, with what the student typed; nothing is stored. */
export async function checkTyped(rt: Runtime, login: MirrorLogin): Promise<MirrorCheck> {
  if (inDemo(rt)) return "unreachable";
  if (!login.password) return "no-password";
  const http = typedHttp(rt, login);
  const address = parseMirrorAddress(login.address);
  if (!http || address === null) return "address";
  if (!(await agreed(rt, address))) return "declined";
  return probe(rt, http, rt.device.mirror.address === address ? rt.device.mirror.writer : null);
}

/** "Verbindung prüfen" in Einstellungen, with what is stored; the line shows the outcome. */
export async function checkStored(rt: Runtime): Promise<MirrorCheck> {
  if (inDemo(rt)) return "unreachable";
  const http = storedHttp(rt);
  if (!http) return "no-password";
  const outcome = await probe(rt, http, rt.device.mirror.writer);
  await save(rt, {
    problem: outcome === "ok" ? null : outcome,
    ...(outcome === "ok" ? { contactAt: rt.deps.clock.now() } : {}),
  });
  return outcome;
}

/**
 * "Zustimmen und einschalten" (or "Speichern" for a server already set up): the check first, then the values, the password and
 * the consent. Another device's manifest there is no failure: the switch goes on and Einstellungen offers "Dieses Gerät
 * übernehmen". A new address forgets what the old server held.
 */
export async function enableMirror(rt: Runtime, login: MirrorLogin): Promise<MirrorCheck> {
  const outcome = await checkTyped(rt, login);
  if (outcome !== "ok" && outcome !== "other-device") return outcome;
  const address = parseMirrorAddress(login.address);
  // A push to the old server must not write what it learnt over the new one's values.
  await stopMirrorPush(rt);
  await mirrorKeychain(rt.deps.secrets).savePassword(login.password);
  const before = rt.device.mirror;
  const sameServer = before.address === address && before.user === login.user;
  await save(rt, {
    ...(sameServer ? {} : FRESH_SERVER),
    on: true,
    consentedAt: before.consentedAt ?? rt.deps.clock.now(),
    address,
    user: login.user,
    writer: before.writer ?? randomId(rt.deps.random, 16),
    problem: outcome === "other-device" ? "other-device" : null,
    contactAt: rt.deps.clock.now(),
  });
  return outcome;
}

/** The switch in Einstellungen for a server set up already; off stops pushing, the copy on the server stays. */
export async function setMirrorOn(rt: Runtime, on: boolean): Promise<void> {
  if (on && rt.device.mirror.consentedAt === null) return;
  if (!on) await stopMirrorPush(rt);
  await save(rt, { on });
}

/** "Dieses Gerät übernehmen": the next push goes on from the other device's manifest; what only that one had stays. */
export async function takeOverMirror(rt: Runtime): Promise<void> {
  await save(rt, { takeOver: true, problem: null });
}

/** "Auf dem Server löschen": `studium-autopilot/` goes with everything in it, then the switch goes off. */
export async function deleteOnServer(rt: Runtime): Promise<"deleted" | "no-password" | AnswerProblem> {
  if (inDemo(rt)) return "unreachable";
  await stopMirrorPush(rt);
  const http = serverHttp(rt);
  if (!http) return "no-password";
  const problem = problemOf(await http({ method: "DELETE", path: "" }), [200, 204, 404]);
  if (problem) return problem;
  await save(rt, { ...FRESH_SERVER, on: false });
  return "deleted";
}

/** "Server entfernen": address, user name, password and consent go; the copy on the server stays. */
export async function forgetMirror(rt: Runtime): Promise<void> {
  await stopMirrorPush(rt);
  await mirrorKeychain(rt.deps.secrets).forget();
  await setDevice(rt, "mirror", NO_MIRROR);
}
