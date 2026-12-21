/**
 * The alert mail to Philip (docs/connector.md › Deploying › Alerts), sent through Cloudflare Email Routing's `send_email` binding
 * to the address in the Worker secret `ALERT_TO`, which Philip verified as a destination address of the account. A request's
 * alert is noted while the request runs and mailed after its answer (`waitUntil`); the hourly check mails what it finds. Nothing
 * here throws or waits for the request: a mail that fails, hangs or finds D1 refusing changes no answer.
 *
 * At most one mail per kind and UTC day goes out, whatever the load: each isolate tries a kind at most once an hour, and D1's
 * gate (`alertGate.ts`) lets one of them through. When D1 refuses the gate, a request mails nothing and the hourly check sends
 * one mail a run, so at most 24 a day, while D1 refuses.
 */
import type { AlertGate } from "./alertGate";
import { LEASE_MS, nextUtcDay } from "./alertGate";
import { alertMail, severityOf, type MailInput, type Numbers } from "./alertText";
import type { Finding } from "./healthRules";
import { TIMEOUT, withTimeout } from "./timeout";

/** The part of Cloudflare's `SendEmail` binding the mail uses: the structured `send()`. */
export interface SendEmail {
  send(message: { from: { email: string; name: string }; to: string; subject: string; text: string }): Promise<unknown>;
}

/** The sender, on the connector's own domain (the binding allows only it: `allowed_sender_addresses` in wrangler.toml). */
export const SENDER = { email: "connector-alerts@studium-autopilot.de", name: "Studium Autopilot connector" };
export const SEND_TIMEOUT_MS = 10_000;
const WEEK_MS = 7 * 86_400_000;

export interface MailDeps {
  gate: AlertGate;
  /** The binding and the recipient; null when either is missing: then nothing is claimed, so the mail goes once both are set. */
  mailer: SendEmail | null;
  to: string | null;
  log: (entry: Record<string, unknown>) => void;
  timeoutMs?: number;
}

/** Where the run comes from: a request's alert, the hourly check, the daily one (which leaves a refused gate to the hourly). */
export type Origin = "request" | "hourly" | "daily";

/** One address, as `ALERT_TO` must hold it; anything else counts as unset. Never logged. */
export function recipientOf(value: string | undefined): string | null {
  const text = (value ?? "").trim();
  return text.length <= 254 && /^[^\s@<>()[\],;:"\\]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/.test(text) ? text : null;
}

/** The gate's row for a finding: a version's `ready` mail once per version, every other kind by its name. */
export const gateKey = (finding: Finding) =>
  finding.name === "ready" ? `ready:${String(finding.version ?? "unknown")}` : finding.name;

/** Until when a mail that went out holds its kind: `ready` for good, `weekly` six days, every other kind until 00:00 UTC. */
function heldUntil(finding: Finding, now: number): number {
  if (finding.name === "ready") return Number.MAX_SAFE_INTEGER;
  return finding.name === "weekly" ? nextUtcDay(now) + WEEK_MS - 86_400_000 : nextUtcDay(now);
}

/** Cloudflare's error code (`E_RECIPIENT_NOT_ALLOWED`, …), never its message, which may quote the address. */
function codeOf(error: unknown): string {
  if (error === TIMEOUT) return "timeout";
  if (error instanceof TypeError) return "type_error";
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" && /^E_[A-Z_]{1,40}$/.test(code) ? code : "error";
}

interface Target {
  mailer: SendEmail;
  to: string;
}

async function send(deps: MailDeps, target: Target, mail: MailInput): Promise<boolean> {
  const kinds = mail.findings.map((finding) => finding.name);
  const { subject, text } = alertMail(mail);
  try {
    // `then`: a binding that throws at once fails the same way as one that rejects.
    const sent = Promise.resolve().then(() => target.mailer.send({ from: SENDER, to: target.to, subject, text }));
    await withTimeout(sent, deps.timeoutMs ?? SEND_TIMEOUT_MS);
    deps.log({ alert_mail: "sent", kinds, ...(mail.ungated ? { ungated: true } : {}) });
    return true;
  } catch (error) {
    deps.log({ alert_mail: "not_sent", kinds, code: codeOf(error) });
    return false;
  }
}

/**
 * Mails what of `findings` the gate lets through, in one mail; a check's mail also names the alerts and warnings it found that
 * the gate held. With the gate refusing, the hourly check mails every alert and
 * warning (not the notices) once this run, with `mail_gate_failed` when D1 answered its read; requests and the daily check mail
 * nothing then. Never rejects.
 */
export async function deliver(
  deps: MailDeps,
  found: Finding[],
  now: number,
  origin: Origin,
  numbers: Numbers | null = null,
): Promise<void> {
  try {
    // One finding per gate row: `connector_full` may come for the links and for the bytes, and is one mail with both.
    const byKey = new Map<string, Finding>();
    for (const finding of found) byKey.set(gateKey(finding), { ...byKey.get(gateKey(finding)), ...finding });
    const findings = [...byKey.values()];
    if (findings.length === 0) return;
    if (deps.mailer === null || deps.to === null) {
      deps.log({ alert_mail: "unset", kinds: findings.map((finding) => finding.name) });
      return;
    }
    const target = { mailer: deps.mailer, to: deps.to };
    // Every kind in one claim, whatever their number: a cron's D1 queries are counted (alertGate.ts).
    const granted = await deps.gate.claim(findings.map(gateKey), now).catch(() => null);
    if (granted === null) {
      deps.log({ alert_mail: "gate_refused", kinds: findings.map((finding) => finding.name) });
      if (origin !== "hourly") return;
      const ungated = findings.filter((finding) => severityOf(finding) !== "notice");
      if (!ungated.some((finding) => finding.name === "d1_unavailable")) ungated.unshift({ name: "mail_gate_failed" });
      await send(deps, target, { findings: ungated, now, numbers, ungated: true });
      return;
    }
    const claimed = findings.filter((finding) => granted.has(gateKey(finding)));
    if (claimed.length === 0) return;
    // The check found these too, and they hold now: the gate only says they were mailed already (or are tried again within the
    // hour). Named in the mail, so the weekly and the `ready` mail never read "no alert" while one holds.
    const holding =
      origin === "request"
        ? []
        : findings.filter((finding) => !claimed.includes(finding) && severityOf(finding) !== "notice");
    if (!(await send(deps, target, { findings: claimed, now, numbers, holding }))) return;
    // Unrecorded, the claim's hour still holds each; then at most one more mail of that kind an hour.
    await deps.gate
      .sent(claimed.map((finding) => ({ kind: gateKey(finding), until: heldUntil(finding, now) })))
      .catch(() => claimed.forEach((finding) => deps.log({ alert_mail: "unrecorded", kind: finding.name })));
  } catch {
    deps.log({ alert_mail: "error" });
  }
}

/** A request's alerts, kept in this isolate until the request's answer is out. */
export interface AlertOutbox {
  /** Never throws: the alert's request goes on as before. */
  note(finding: Finding, now: number): void;
  pending(): boolean;
  /** Mails what was noted; never rejects. For `waitUntil`, after the answer. */
  flush(now: number): Promise<void>;
}

export function alertOutbox(deps: MailDeps): AlertOutbox {
  // Per kind, when this isolate may try again: a request's alert reaches the gate at most once an hour per isolate, so a flood
  // of failing requests asks D1 nothing more.
  const tried = new Map<string, number>();
  let queued: Finding[] = [];
  return {
    note(finding, now) {
      try {
        const key = gateKey(finding);
        if ((tried.get(key) ?? 0) > now) return;
        tried.set(key, now + LEASE_MS);
        queued.push(finding);
      } catch {
        // An alert that can't be noted is still in the log line beside it.
      }
    },
    pending: () => queued.length > 0,
    async flush(now) {
      const findings = queued;
      queued = [];
      await deliver(deps, findings, now, "request");
    },
  };
}
