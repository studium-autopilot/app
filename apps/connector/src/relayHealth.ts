/**
 * The sync relay's part of the Worker's health check (design §3a), run by the crons after the relay's janitor, its findings mailed
 * with the connector's in one mail (`alertCheck.ts`). Hourly it asks Cloudflare's analytics for the account's shared free limits
 * (layer 2, `analytics.ts`) whenever the token is set, also while the relay is off, since the connector shares them: `free_half`
 * at half of any, and, while the relay is on, the brake step they call for. Each run it judges the relay's own day (layer 1):
 * half of a budget, half the day's creations, and the step in force. While the relay is on, a missing token or an analytics
 * request that failed is a finding too: then only layer 1 brakes the relay.
 */
import {
  BUDGETS,
  brakeStep,
  budgetCounts,
  openCounts,
  type Relay,
  type RelayReading,
  type Step,
} from "@studium-autopilot/relay/server";
import { analyticsCredentials, readAccountUsage, type Fetcher } from "./analytics";
import { FREE_LIMITS, judgeAccount, judgeRelay, type Finding, type RelayShare } from "./healthRules";

const DAY_MS = 86_400_000;

export interface RelayHealthInput {
  env: { CF_ANALYTICS_TOKEN?: string; CF_ACCOUNT_ID?: string };
  /** The relay while its switch is on and it has its storage; null otherwise. */
  relay: Relay | null;
  /** Whether the switch is on (a relay that is on but lacks its storage still wants the analytics). */
  on: boolean;
  fetcher: Fetcher;
  now: number;
  /** The hourly run asks Cloudflare; the daily one judges the relay's own day only. */
  hourly: boolean;
}

/** The relay's own share of the shared limits Cloudflare counts. */
const shareOf = (reading: RelayReading): RelayShare => ({
  requests: reading.totals.requests,
  d1RowsRead: reading.totals.rowsRead,
  d1RowsWritten: reading.totals.rowsWritten,
});

/** What the relay's part of the check found; never rejects. */
export async function relayFindings(input: RelayHealthInput): Promise<Finding[]> {
  const findings: Finding[] = [];
  const reading = input.relay ? await input.relay.reading().catch(() => null) : null;
  let shared: { step: Step; reasons: string } = { step: 0, reasons: "" };
  if (input.hourly) {
    const credentials = analyticsCredentials(input.env);
    if (credentials === null) {
      if (input.on) findings.push({ name: "analytics_unset" });
    } else {
      const read = await readAccountUsage(input.fetcher, credentials, input.now);
      if (read.kind === "failed") {
        if (input.on) findings.push({ name: "analytics_failed", reason: read.reason });
      } else {
        const judged = judgeAccount(read.usage, FREE_LIMITS, input.now, reading ? shareOf(reading) : null);
        findings.push(...judged.findings);
        shared = { step: judged.step, reasons: judged.reasons.join(",") };
        const until = (Math.floor(input.now / DAY_MS) + 1) * DAY_MS;
        if (input.relay && judged.step > 0)
          await input.relay.brake(judged.step, shared.reasons, until).catch(() => false);
      }
    }
  }
  if (reading) {
    const counts = budgetCounts(reading.totals);
    const own = brakeStep(counts, openCounts(reading.totals));
    const held = reading.brake.until > input.now ? reading.brake : { step: 0, reasons: "" };
    // The highest of the three in force now, with the reasons that set it.
    const [step, reasons] = [
      [held.step, held.reasons],
      [own.step, own.reasons.join(",")],
      [shared.step, shared.reasons],
    ].reduce((best, next) => ((next[0] as number) > (best[0] as number) ? next : best)) as [number, string];
    findings.push(
      ...judgeRelay({
        counts: { ...counts, unauthenticated: reading.totals.unauthenticated },
        budgets: { ...BUDGETS },
        step,
        reasons,
      }),
    );
  }
  return findings;
}
