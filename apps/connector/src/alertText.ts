/**
 * The alert mail's words (docs/connector.md › Deploying › Alerts): which kinds held, their numbers, the time in UTC and in
 * Berlin, and what Philip does about each, with the section of docs/connector.md that explains it. A mail is built only from a
 * kind's name, the numbers of its finding and the few names below (an endpoint, a version): nothing a request sent, so no token,
 * code, invite, pepper, link id, address or student's text can reach it, whatever a finding carries.
 */
import { FULL_BYTES, LINKS_PER_DAY, MAX_LINKS } from "@studium-autopilot/connector";
import { berlinOffsetMinutes, formatClock, toBerlin } from "@studium-autopilot/core";
import type { Finding } from "./healthRules";
import { RELAY_KINDS } from "./relayAlertText";

export interface Mail {
  subject: string;
  text: string;
}

/** What the hourly check read, for the mail's numbers line; null when it couldn't (a request's alert, or D1 refusing). */
export interface Numbers {
  links: number;
  linksToday: number;
  sizeAfter: number | null;
}

export interface MailInput {
  findings: Finding[];
  now: number;
  numbers: Numbers | null;
  /** D1 refused the gate, so this mail can't be deduplicated: it comes from the hourly check, once a run. */
  ungated?: boolean;
  /**
   * The check's alerts and warnings that hold now but the gate kept out of this mail (mailed earlier this UTC day, or claimed
   * within the hour and tried again then): named in one line, so no mail says "no alert" while one holds.
   */
  holding?: Finding[];
}

type Severity = "alert" | "warning" | "notice";
interface Kind {
  severity: Severity;
  says: (finding: Finding) => string;
  /** What to do, the same for every finding of the kind or by what it names (`attest_refused`'s kind). */
  todo: string | ((finding: Finding) => string);
  docs: string;
}

const LIMITS_DOC = "docs/connector.md › Limits";
const DEPLOY = "apps/connector/scripts/deploy-phase3.sh";
const HEALTH = "node apps/connector/scripts/health.mjs";
/** The endpoints the connector names in a `failed` alert (`ENDPOINTS` in packages/connector/src/connector.ts), and `other`. */
const ENDPOINTS = new Set(["/mcp", "/open/mcp", "/authorize", "/token", "/register", "/revoke", "/v1/link", "/v1/snapshot", "other"]);

const num = (finding: Finding, key: string): string => (typeof finding[key] === "number" ? String(finding[key]) : "?");
const mb = (bytes: unknown) => (typeof bytes === "number" ? `${(bytes / 1_000_000).toFixed(1)} MB` : "?");
const endpointOf = (finding: Finding) => (typeof finding.endpoint === "string" && ENDPOINTS.has(finding.endpoint) ? finding.endpoint : "other");
/** An `attest_refused` reason as the verifiers name them (`AttestRefusal`, `KeyAttestRefusal`: format, root-software, …), else `other`. */
const reasonOf = (finding: Finding) => (typeof finding.reason === "string" && /^[a-z][a-z-]{0,15}$/.test(finding.reason) ? finding.reason : "other");
/** The refused proof's kind: App Attest's unless the line names another (`attest/attester.ts`). */
const proofKind = (finding: Finding) => (typeof finding.kind === "string" && /^[a-z][a-z-]{0,31}$/.test(finding.kind) ? finding.kind : "app-attest");
const proofOf = (finding: Finding) => (proofKind(finding) === "app-attest" ? "an App Attest attestation" : `a proof of kind ${proofKind(finding)}`);
/** What students failing to link may mean, by the kind's switch. */
const REFUSED_TODO: Record<string, string> = {
  "app-attest":
    "If students can't link (mostly app or environment), APP_ATTEST_APP_ID doesn't name the app's team and bundle id, or the build lacks the production entitlement; unsetting APP_ATTEST_APP_ID stops linking from the app.",
  "android-key":
    "root-software and boot are emulators and unlocked phones. If students can't link, ANDROID_KEY_APP is wrong or the status list missing.",
};
const refusedTodo = (finding: Finding) =>
  `One now and then is a modified app or a script. ${REFUSED_TODO[proofKind(finding)] ?? "If students can't link, check that kind's switch."}`;
const versionOf = (finding: Finding) => (typeof finding.version === "string" && /^[0-9a-f-]{1,36}$/.test(finding.version) ? finding.version.slice(0, 8) : "unknown");
/** `connector_full` names the links or the bytes, whichever reached its cap (both from a request's alert). */
const fullBy = (finding: Finding) =>
  [typeof finding.links === "number" ? `${finding.links} links (cap ${MAX_LINKS})` : "", typeof finding.bytes === "number" ? `D1 at ${mb(finding.bytes)} (cap ${mb(FULL_BYTES)})` : ""]
    .filter(Boolean)
    .join(", ");

const D1_TODO = `Usually D1 refusing queries: past its day's 100,000 rows written or 5 million read every query fails until 00:00 UTC. Run \`${HEALTH}\` for D1's last 24 hours and read the \`failed\` lines in Workers Logs (the Worker's Observability). A leaked invite can make credentials that write: \`${DEPLOY} --rotate-invite\` stops new ones.`;

const KINDS: Record<string, Kind> = {
  ...RELAY_KINDS,
  invite_unset: {
    severity: "alert",
    says: () => "The INVITE secret is missing or not 32 bytes of base64url, so no link can be made: POST /v1/link answers 403.",
    todo: `Run ${DEPLOY}: its step 4 sets a missing secret (with ~/.studium-autopilot/connector-invite gone, --rotate-invite).`,
    docs: `${LIMITS_DOC} › The invite; Deploying › Secrets`,
  },
  pepper_unset: {
    severity: "alert",
    says: () => "The PEPPER secret is missing or not 32 bytes of base64url, so every request answers 503 not_configured.",
    todo: `Run ${DEPLOY}: its step 4 sets a missing secret. A new pepper only ends the sign-ins in flight.`,
    docs: "docs/connector.md › Deploying › Secrets",
  },
  size_unknown: {
    severity: "alert",
    says: () => "D1 reported no size_after, so the size check fails closed: every new link is refused.",
    todo: `Check Cloudflare's D1 status; \`${HEALTH}\` reads the size as D1's API reports it. Nothing to roll back: linked students are unaffected.`,
    docs: `${LIMITS_DOC} › D1's 500 MB; Deploying › D1 measurements (size_after)`,
  },
  connector_full: {
    severity: "alert",
    says: (finding) => `The connector is full: ${fullBy(finding) || "links or bytes at their cap"}. New links are refused; linked students are unaffected.`,
    todo: `If the links aren't real students', the invite has leaked: \`${DEPLOY} --rotate-invite\`, then delete those links by hand. Otherwise D1's room is the limit (What is left).`,
    docs: `${LIMITS_DOC} › D1's 500 MB`,
  },
  links_today: {
    severity: "alert",
    says: (finding) => `${num(finding, "links")} links were made this UTC day, the cap: no new link until 00:00 UTC.`,
    todo: `If that many students didn't link today, the invite has leaked: \`${DEPLOY} --rotate-invite\`.`,
    docs: `${LIMITS_DOC} › New links: 300 a UTC day`,
  },
  failed: {
    severity: "alert",
    says: (finding) => `A request to ${endpointOf(finding)} threw and was answered 503 temporarily_unavailable (the consent page: its error page).`,
    todo: D1_TODO,
    docs: `${LIMITS_DOC} › D1 rows written a day; Deploying › Alerts`,
  },
  d1_unavailable: {
    severity: "alert",
    says: () => "The hourly check couldn't read D1's totals.",
    todo: D1_TODO,
    docs: `${LIMITS_DOC} › D1 rows written a day; Deploying › Alerts`,
  },
  attest_refused: {
    severity: "alert",
    says: (finding) => `POST /v1/link refused ${proofOf(finding)} (${reasonOf(finding)}): that device got no link.`,
    todo: refusedTodo,
    docs: "docs/connector.md › App Attest; Android key",
  },
  app_attest_invalid: {
    severity: "alert",
    says: () => "APP_ATTEST_APP_ID is set but isn't <team id>.<bundle id>, so App Attest is off: no student can link from the app (POST /v1/link/challenge answers 403 app_attest_off).",
    todo: 'A Worker secret: `npx wrangler secret put APP_ATTEST_APP_ID --env=""` in apps/connector, the 10 capitals and digits of the team id, a dot and the bundle id, no space or line break; or `secret delete` to keep it off.',
    docs: "docs/connector.md › App Attest › The switch",
  },
  link_open_invalid: {
    severity: "alert",
    says: () => "LINK_OPEN is set but isn't <bits> or <bits>x<parts> (bits 1-30, parts 1-16), so linking without an attestation is off (POST /v1/link/challenge with kind open answers 403 open_off).",
    todo: 'A Worker variable: set it as docs/connector.md says, or delete it to keep it off.',
    docs: "docs/connector.md › Linking without an attestation",
  },
  open_links_today: {
    severity: "alert",
    says: (finding) => `${num(finding, "links")} links were made without an attestation this UTC day, their cap: no such link until 00:00 UTC; attested devices still link.`,
    todo: "If that many Windows, Mac or unattested Android students didn't link today, a script is spending the work: delete LINK_OPEN to switch it off.",
    docs: "docs/connector.md › Linking without an attestation",
  },
  apns_unset: {
    severity: "alert",
    says: () => "An iPhone was to be woken for a file, but APNS_KEY, APNS_KEY_ID or APNS_APP_ID is missing or doesn't import: no iPhone gets file requests, and get_document answers that the phone can't be woken.",
    todo: 'Worker secrets: `npx wrangler secret put APNS_KEY --env=""` in apps/connector with the .p8 file\'s text, `APNS_KEY_ID` with its 10-character id, `APNS_APP_ID` as <team id>.<bundle id>.',
    docs: "docs/connector.md › Files › Push",
  },
  fcm_unset: {
    severity: "alert",
    says: () => "An Android phone was to be woken for a file, but FCM_SERVICE_ACCOUNT is missing or isn't a service account's JSON key: no Android phone gets file requests.",
    todo: 'A Worker secret: `npx wrangler secret put FCM_SERVICE_ACCOUNT --env=""` in apps/connector with the Firebase project\'s service account key file, as one line of JSON.',
    docs: "docs/connector.md › Files › Push",
  },
  android_key_invalid: {
    severity: "alert",
    says: () => "ANDROID_KEY_APP isn't <package>:<sha256>[,<sha256>], so android-key is off.",
    todo: 'A Worker secret: `npx wrangler secret put ANDROID_KEY_APP --env=""` in apps/connector, as the docs say; or `secret delete`.',
    docs: "docs/connector.md › Android key › The switch",
  },
  attest_status_stale: {
    severity: "alert",
    says: (finding) =>
      `Google's attestation status list ${typeof finding.days === "number" ? `was last checked ${finding.days} days ago` : "was never checked"}; android-key goes off ${num(finding, "off_after_days")} days after the last check.`,
    todo: "Read the status cron's attest_status lines in Workers Logs: failed is Google or the network, refused a list under 100 entries.",
    docs: "docs/connector.md › Android key › The status list",
  },
  attest_roots_changed: {
    severity: "alert",
    says: () => "Google's attestation roots aren't the pinned keys; chains on a new root are refused until a deploy.",
    todo: "Check Google's key attestation page; a new root goes into GOOGLE_ROOT_KEYS (attest/googleRoots.ts) by a reviewed commit.",
    docs: "docs/connector.md › Android key › The status list",
  },
  mail_gate_failed: {
    severity: "alert",
    says: () => "D1 answered the hourly check but refused the alert mail's gate (the table alert_mail), so alerts from requests can't be mailed.",
    todo: "Check that migrations/0002_alert_mail.sql is applied (the deploy's step 2); otherwise as for failed.",
    docs: "docs/connector.md › Deploying › Alerts",
  },
  unexpected_links: {
    severity: "alert",
    says: (finding) => `${num(finding, "links")} links, ${num(finding, "expected")} expected.`,
    todo: `Only Philip and the deploy agent have the invite: \`${DEPLOY} --rotate-invite\`.`,
    docs: "docs/connector.md › Deploying › Demo only",
  },
  connector_filling: {
    severity: "warning",
    says: (finding) => `D1 holds ${mb(finding.bytes)}; new links stop at ${mb(FULL_BYTES)}.`,
    todo: "Nothing breaks yet. Decide before it fills: delete links that aren't real students', or plan for more room.",
    docs: `${LIMITS_DOC} › D1's 500 MB`,
  },
  links_filling: {
    severity: "warning",
    says: (finding) => `${num(finding, "links")} links; new links stop at ${num(finding, "full_at")}.`,
    todo: "Nothing breaks yet. If they aren't real students', the invite has leaked.",
    docs: `${LIMITS_DOC} › D1's 500 MB`,
  },
  links_today_filling: {
    severity: "warning",
    says: (finding) => `${num(finding, "links")} links made this UTC day; new links stop at ${num(finding, "stop_at")} until 00:00 UTC.`,
    todo: "Nothing breaks yet. If that many students didn't link today, the invite has leaked.",
    docs: `${LIMITS_DOC} › New links: 300 a UTC day`,
  },
  links_count_drift: {
    severity: "warning",
    says: (finding) => `totals counts ${num(finding, "totals")} links, the table holds ${num(finding, "counted")}: the caps count wrong until the nightly recount.`,
    todo: "If the next day's mail still says so, a statement keeps totals wrong: report it.",
    docs: "docs/connector.md › Store",
  },
  ready: {
    severity: "notice",
    says: (finding) => `Version ${versionOf(finding)} is live and its alert channel works: this is its first mail.`,
    todo: "Nothing. Alerts come from this address; a Monday without the weekly mail means the channel broke.",
    docs: "docs/connector.md › Deploying › Alerts",
  },
  weekly: {
    severity: "notice",
    says: () => "The weekly mail: the hourly check runs and mails reach you.",
    todo: "Nothing, unless this mail names an alert or a warning (above, or as still holding).",
    docs: "docs/connector.md › Deploying › Alerts",
  },
};

const generic = (finding: Finding): Kind => ({
  severity: /_(filling|rising|drift|unreadable)$/.test(finding.name) ? "warning" : "alert",
  says: (one) => Object.entries(one).filter(([, value]) => typeof value === "number").map(([key, value]) => `${key} ${value}`).join(", ") || "Held.",
  todo: `Run \`${HEALTH}\`.`,
  docs: "docs/connector.md › Deploying › Alerts",
});

/** A kind's name as the connector writes them; anything else (never expected) as `unknown`. */
const nameOf = (finding: Finding) => (/^[a-z][a-z0-9_]{0,40}$/.test(finding.name) ? finding.name : "unknown");
const kindOf = (finding: Finding): Kind => (Object.hasOwn(KINDS, finding.name) ? KINDS[finding.name] : undefined) ?? generic(finding);

export const severityOf = (finding: Finding): Severity => kindOf(finding).severity;

/** "2026-11-22 22:47 UTC (23:47 in Berlin, UTC+1)". */
export function bothTimes(ms: number): string {
  const utc = new Date(ms).toISOString();
  const { date, minute } = toBerlin(ms);
  const berlinDate = date === utc.slice(0, 10) ? "" : `${date} `;
  return `${utc.slice(0, 10)} ${utc.slice(11, 16)} UTC (${berlinDate}${formatClock(minute)} in Berlin, UTC+${berlinOffsetMinutes(ms) / 60})`;
}

/** "alert a, b; warning c": the alerts and warnings by name, alerts first; empty when there are none. */
function named(findings: Finding[]): string {
  const by = (severity: Severity) => findings.filter((finding) => severityOf(finding) === severity).map(nameOf);
  const [alerts, warnings] = [by("alert"), by("warning")];
  return [alerts.length > 0 ? `alert ${alerts.join(", ")}` : "", warnings.length > 0 ? `warning ${warnings.join(", ")}` : ""].filter(Boolean).join("; ");
}

function subjectOf(input: MailInput): string {
  const found = named(input.findings);
  if (found) return `Connector ${found}`;
  const holding = named(input.holding ?? []);
  if (input.findings.some((finding) => finding.name === "ready")) return `Connector: the alert channel works${holding ? `, still holding ${holding}` : ""}`;
  return `Connector: weekly check, ${holding ? `still holding ${holding}` : "no alert"}`;
}

function numbersLine({ links, linksToday, sizeAfter }: Numbers): string {
  const size = sizeAfter === null ? "D1 size not reported" : `D1 size ${mb(sizeAfter)} (new links stop at ${mb(FULL_BYTES)})`;
  return `Numbers: ${links} links (new links stop at ${MAX_LINKS}), ${linksToday} made this UTC day (cap ${LINKS_PER_DAY}), ${size}.`;
}

export function alertMail(input: MailInput): Mail {
  const order: Severity[] = ["alert", "warning", "notice"];
  const findings = [...input.findings].sort((a, b) => order.indexOf(severityOf(a)) - order.indexOf(severityOf(b)));
  const blocks = findings.map((finding) => {
    const kind = kindOf(finding);
    const todo = typeof kind.todo === "string" ? kind.todo : kind.todo(finding);
    return [`${kind.severity.toUpperCase()} ${nameOf(finding)}`, kind.says(finding), `What to do: ${todo}`, `More: ${kind.docs}`].join("\n");
  });
  const footer = input.ungated
    ? "D1 refused the query that keeps this mail to one a day, so the hourly check sends it once a run while D1 refuses, and alerts from requests aren't mailed meanwhile."
    : "Each kind is mailed at most once a UTC day; a condition that still holds is mailed again the next day.";
  const holding = named(input.holding ?? []);
  const text = [
    "Studium Autopilot connector, https://mcp.studium-autopilot.de",
    `Checked ${bothTimes(input.now)}`,
    "",
    blocks.join("\n\n"),
    "",
    ...(holding ? [`Still holding, mailed earlier this UTC day or tried again within the hour: ${holding}.`, ""] : []),
    ...(input.numbers ? [numbersLine(input.numbers), ""] : []),
    footer,
    "Workers Logs (the Worker's Observability) keep each alert line for 3 days. How these mails work: docs/connector.md › Deploying › Alerts.",
  ].join("\n");
  return { subject: subjectOf(input), text };
}
