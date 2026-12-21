/**
 * The alert mail's words (docs/connector.md › Deploying › Alerts): which kinds held, their numbers, the time in UTC and in
 * Berlin, and what Philip does about each, with the section of docs/connector.md that explains it. A mail is built only from a
 * kind's name, the numbers of its finding and the few names below (an endpoint, a version): nothing a request sent, so no token,
 * code, invite, pepper, link id, address or student's text can reach it, whatever a finding carries.
 */
import { FULL_BYTES, LINKS_PER_DAY, MAX_LINKS } from "@studium-autopilot/connector";
import { berlinOffsetMinutes, formatClock, toBerlin } from "@studium-autopilot/core";
import type { Finding } from "./healthRules";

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

import { HEALTH, KINDS, mb, type Kind, type Severity } from "./alertKinds";

const generic = (finding: Finding): Kind => ({
  severity: /_(filling|rising|drift|unreadable)$/.test(finding.name) ? "warning" : "alert",
  says: (one) =>
    Object.entries(one)
      .filter(([, value]) => typeof value === "number")
      .map(([key, value]) => `${key} ${value}`)
      .join(", ") || "Held.",
  todo: `Run \`${HEALTH}\`.`,
  docs: "docs/connector.md › Deploying › Alerts",
});

/** A kind's name as the connector writes them; anything else (never expected) as `unknown`. */
const nameOf = (finding: Finding) => (/^[a-z][a-z0-9_]{0,40}$/.test(finding.name) ? finding.name : "unknown");
const kindOf = (finding: Finding): Kind =>
  (Object.hasOwn(KINDS, finding.name) ? KINDS[finding.name] : undefined) ?? generic(finding);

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
  return [
    alerts.length > 0 ? `alert ${alerts.join(", ")}` : "",
    warnings.length > 0 ? `warning ${warnings.join(", ")}` : "",
  ]
    .filter(Boolean)
    .join("; ");
}

function subjectOf(input: MailInput): string {
  const found = named(input.findings);
  if (found) return `Connector ${found}`;
  const holding = named(input.holding ?? []);
  if (input.findings.some((finding) => finding.name === "ready"))
    return `Connector: the alert channel works${holding ? `, still holding ${holding}` : ""}`;
  return `Connector: weekly check, ${holding ? `still holding ${holding}` : "no alert"}`;
}

function numbersLine({ links, linksToday, sizeAfter }: Numbers): string {
  const size =
    sizeAfter === null ? "D1 size not reported" : `D1 size ${mb(sizeAfter)} (new links stop at ${mb(FULL_BYTES)})`;
  return `Numbers: ${links} links (new links stop at ${MAX_LINKS}), ${linksToday} made this UTC day (cap ${LINKS_PER_DAY}), ${size}.`;
}

export function alertMail(input: MailInput): Mail {
  const order: Severity[] = ["alert", "warning", "notice"];
  const findings = [...input.findings].sort((a, b) => order.indexOf(severityOf(a)) - order.indexOf(severityOf(b)));
  const blocks = findings.map((finding) => {
    const kind = kindOf(finding);
    const todo = typeof kind.todo === "string" ? kind.todo : kind.todo(finding);
    return [
      `${kind.severity.toUpperCase()} ${nameOf(finding)}`,
      kind.says(finding),
      `What to do: ${todo}`,
      `More: ${kind.docs}`,
    ].join("\n");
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
