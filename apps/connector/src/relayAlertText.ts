/**
 * The alert mail's words for the sync relay's kinds and the account's shared free limits (docs/relay.md), joined into
 * the mail's kinds (`alertText.ts`). As there, a mail is built only from a kind's name, its finding's numbers and names from the
 * fixed lists below (a budget, a shared limit, a GraphQL failure's reason): nothing a request or Cloudflare's answer could carry.
 */
import type { Finding } from "./healthRules";

export interface RelayKind {
  severity: "alert" | "warning";
  says: (finding: Finding) => string;
  todo: string;
  docs: string;
}

const RELAY_DOC = "docs/relay.md › Budgets and the brake";
const HEALTH = "node apps/connector/scripts/health.mjs --relay";
/** The relay's budgets and the account's shared limits, as findings and the brake's reasons name them. */
const BUDGET_NAMES = [
  "requests",
  "unauthenticated",
  "rowsWritten",
  "rowsRead",
  "classA",
  "classB",
  "bytes",
  "creations",
];
const SHARED_NAMES = [
  "requests",
  "d1_rows_read",
  "d1_rows_written",
  "d1_bytes",
  "d1_database_bytes",
  "r2_bytes",
  "r2_class_a",
  "r2_class_b",
];
const ANALYTICS_REASONS = ["http", "graphql", "shape", "timeout"];

const n = (value: unknown) =>
  typeof value === "number" ? String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ",") : "?";
const percent = (value: unknown, of: unknown) =>
  typeof value === "number" && typeof of === "number" && of > 0 ? `${Math.round((100 * value) / of)} %` : "?";

/** "requests 16,000 of 30,000 (53 %), …" for the names of `known` the finding carries with `<name><suffix>` beside them. */
function shares(
  finding: Finding,
  known: readonly string[],
  suffix: string,
  extra: (name: string) => string = () => "",
): string {
  return known
    .filter((name) => typeof finding[name] === "number")
    .map(
      (name) =>
        `${name} ${n(finding[name])} of ${n(finding[`${name}${suffix}`])} (${percent(finding[name], finding[`${name}${suffix}`])})${extra(name)}`,
    )
    .join("; ");
}

/** The brake's reasons, only names from the two lists. */
const reasonsOf = (finding: Finding) =>
  String(finding.reasons ?? "")
    .split(",")
    .filter((reason) => BUDGET_NAMES.includes(reason) || SHARED_NAMES.includes(reason))
    .join(", ") || "not named";

const stepTodo = `Nothing is lost: devices keep their changes and send them after 00:00 UTC, when the day's budgets reset and the brake ends. If it comes from the relay's own budget, check the day in \`${HEALTH}\`: a flood of genuine devices is the residual risk (docs/relay.md).`;

export const RELAY_KINDS: Record<string, RelayKind> = {
  free_half: {
    severity: "warning",
    says: (finding) =>
      `A free limit the connector and the relay share is at half or more: ${shares(
        finding,
        SHARED_NAMES,
        "_limit",
        (name) =>
          [
            typeof finding[`${name}_projected`] === "number"
              ? `, ${n(finding[`${name}_projected`])} by 00:00 UTC at this pace`
              : "",
            typeof finding[`relay_${name}`] === "number" ? `, the relay's ${n(finding[`relay_${name}`])}` : "",
          ].join(""),
      )}.`,
    todo: "Nothing breaks yet. Past 70 % the relay takes no new devices, past 85 % no writes, past 95 % of the requests or D1's rows it is off until 00:00 UTC; the connector is never braked. If the connector's own share grows, see docs/connector.md › Limits.",
    docs: RELAY_DOC,
  },
  relay_budget_half: {
    severity: "warning",
    says: (finding) =>
      `The relay has used half or more of its own budget today: ${shares(finding, BUDGET_NAMES, "_budget")}.`,
    todo: "Nothing breaks yet. At 80 % of any budget the relay takes no new devices; the connector keeps its 70 % whatever the relay does.",
    docs: RELAY_DOC,
  },
  relay_creations_day: {
    severity: "warning",
    says: (finding) =>
      `${n(finding.creations)} sync spaces were created this UTC day; new ones stop at ${n(finding.budget)} until 00:00 UTC.`,
    todo: "If that many students didn't set up the relay today, an App Attest key or the invite is being misused: see docs/relay.md › Creating a space.",
    docs: RELAY_DOC,
  },
  relay_open_pool_used: {
    severity: "alert",
    says: (finding) =>
      `A sync space through the open gate (proof of work) was refused: ${n(finding.today)} of ${n(finding.per_day)} made this UTC day, ${n(finding.standing)} of ${n(finding.at_once)} standing. Devices without an attestation (Windows, a Mac, an Android without a hardware key) can't set up the relay until the pool frees; attested ones and joins are unaffected.`,
    todo: "If that many students without an iPhone didn't set up the relay, a script is spending the work: raise SYNC_OPEN's bits or delete it to switch the open gate off (docs/relay.md › Creating a space).",
    docs: "docs/relay.md › Creating a space",
  },
  relay_open_share_used: {
    severity: "alert",
    says: (finding) =>
      `Sync spaces made through the open gate (proof of work) used up their share of the relay's day: ${shares(finding, BUDGET_NAMES, "_share")}. They wait until 00:00 UTC; spaces with an attested device go on.`,
    todo: "If that many students without an iPhone don't sync yet, a script is using their share: raise SYNC_OPEN's bits or delete it to take no new such spaces (docs/relay.md › Creating a space). Nothing is lost: their devices keep their changes and send them after 00:00 UTC.",
    docs: RELAY_DOC,
  },
  sync_open_invalid: {
    severity: "alert",
    says: () =>
      "SYNC_OPEN is set but isn't <bits> or <bits>x<parts> (bits 1-30, parts 1-16), so the open gate is off: devices without an attestation can't set up the relay (POST /v1/sync/challenge with kind open answers 403 gate_off).",
    todo: "A Worker variable: set it as docs/relay.md › Creating a space says, or delete it to keep it off.",
    docs: "docs/relay.md › Creating a space",
  },
  relay_new_paused: {
    severity: "alert",
    says: (finding) =>
      `The relay takes no new devices until 00:00 UTC (POST /v1/sync/space and join/claim answer 503 relay_full): ${reasonsOf(finding)} at their limit.`,
    todo: stepTodo,
    docs: RELAY_DOC,
  },
  relay_writes_paused: {
    severity: "alert",
    says: (finding) =>
      `The relay takes no file uploads, labels or new codes until 00:00 UTC (they answer 503 relay_paused, scope writes); devices still receive: ${reasonsOf(finding)} at their limit.`,
    todo: stepTodo,
    docs: RELAY_DOC,
  },
  relay_off: {
    severity: "alert",
    says: (finding) =>
      `The relay is off until 00:00 UTC (every /v1/sync/ path answers 503 relay_paused); the connector answers as before: ${reasonsOf(finding)} at their limit.`,
    todo: stepTodo,
    docs: RELAY_DOC,
  },
  relay_unanswered: {
    severity: "warning",
    says: (finding) =>
      `The relay's part of this health check didn't finish within ${n(finding.seconds)} s (its database RELAY or Cloudflare's analytics hung): this mail has the connector's findings only, and the shared limits weren't checked this run.`,
    todo: `One now and then is Cloudflare. Every run: check the relay's D1 in Cloudflare's dashboard and the relay's day with \`${HEALTH}\`; its isolates still brake by their own counts.`,
    docs: RELAY_DOC,
  },
  analytics_unset: {
    severity: "warning",
    says: () =>
      "The relay is on but CF_ANALYTICS_TOKEN or CF_ACCOUNT_ID is missing or malformed: only the relay's own counts brake it, and nobody is warned when the account's shared limits fill.",
    todo: "Make the read-only analytics token (Account Analytics: Read) and set both as Worker secrets (docs/relay.md › Going live).",
    docs: RELAY_DOC,
  },
  analytics_failed: {
    severity: "warning",
    says: (finding) =>
      `Cloudflare's GraphQL Analytics API didn't answer the hourly check (${ANALYTICS_REASONS.includes(String(finding.reason)) ? String(finding.reason) : "other"}): only the relay's own counts brake it this hour.`,
    todo: "One now and then is Cloudflare. Every hour: the token may be revoked or lack Account Analytics: Read, or the query no longer matches Cloudflare's schema (`src/analytics.ts`).",
    docs: RELAY_DOC,
  },
};
