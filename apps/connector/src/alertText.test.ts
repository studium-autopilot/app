/**
 * The alert mail's words: each kind named with its numbers, the time in UTC and in Berlin, what to do and where the docs say
 * more; and nothing else. A finding that carried a secret, an address or a student's text in any field would still give a mail
 * without it: only numbers and the few known names reach the text.
 */
import { describe, expect, it } from "vitest";
import { alertMail, bothTimes, severityOf } from "./alertText";
import type { Finding } from "./healthRules";
import { INVITE, MONDAY_MS } from "./testing";

const PEPPER = "c2VjcmV0LXBlcHBlci1ub3QtcmVhbC0wMDAwMDAwMDA";
const KINDS: Finding[] = [
  { name: "invite_unset" },
  { name: "pepper_unset" },
  { name: "size_unknown" },
  { name: "connector_full", links: 3_000, bytes: 12_345_678 },
  { name: "links_today", links: 300 },
  { name: "failed", endpoint: "/token" },
  { name: "d1_unavailable" },
  { name: "mail_gate_failed" },
  { name: "connector_filling", bytes: 330_000_000, full_at: 400_000_000 },
  { name: "links_filling", links: 2_400, full_at: 3_000 },
  { name: "links_today_filling", links: 240, stop_at: 300 },
  { name: "links_count_drift", counted: 2, totals: 3 },
  { name: "ready", version: "0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0" },
  { name: "weekly" },
  { name: "attest_refused", reason: "app" },
  { name: "app_attest_invalid" },
  { name: "android_key_invalid" },
  { name: "attest_status_stale", days: 3, off_after_days: 14 },
  { name: "attest_roots_changed" },
];

const mailOf = (finding: Finding) => alertMail({ findings: [finding], now: MONDAY_MS, numbers: null }).text;
const todoOf = (finding: Finding) => /^What to do: (.*)$/m.exec(mailOf(finding))?.[1] ?? "";

describe("the attestation kinds' alerts", () => {
  it("name the switch of the kind refused: APP_ATTEST_APP_ID for App Attest, ANDROID_KEY_APP for android-key", () => {
    const apple = todoOf({ name: "attest_refused", reason: "app" });
    const android = todoOf({ name: "attest_refused", reason: "signer", kind: "android-key" });
    expect([apple.includes("APP_ATTEST_APP_ID"), apple.includes("ANDROID_KEY_APP")]).toEqual([true, false]);
    expect([android.includes("ANDROID_KEY_APP"), android.includes("APP_ATTEST_APP_ID")]).toEqual([true, false]);
    expect(mailOf({ name: "attest_refused", reason: "root-software", kind: "android-key" })).toContain("refused a proof of kind android-key (root-software)");
    // A kind without words of its own points at its switch in the docs, never at another kind's.
    expect(todoOf({ name: "attest_refused", reason: "x", kind: "open" })).not.toMatch(/APP_ATTEST_APP_ID|ANDROID_KEY_APP/);
  });

  it("say that each switch is a Worker secret, as docs/connector.md does, never a variable in wrangler.toml", () => {
    for (const name of ["app_attest_invalid", "android_key_invalid"]) {
      expect(todoOf({ name })).toContain("Worker secret");
      expect(todoOf({ name })).toContain("wrangler secret put");
      expect(todoOf({ name })).not.toContain("[vars]");
    }
  });

  it("say how stale the status list is, or that it never was checked", () => {
    expect(mailOf({ name: "attest_status_stale", days: 4, off_after_days: 14 })).toContain("was last checked 4 days ago; android-key goes off 14 days after the last check");
    expect(mailOf({ name: "attest_status_stale", off_after_days: 14 })).toContain("was never checked");
  });
});

describe("the alert mail", () => {
  it("names each kind with its numbers, what to do and the docs' section", () => {
    for (const finding of KINDS) {
      const { subject, text } = alertMail({ findings: [finding], now: MONDAY_MS, numbers: null });
      expect(text).toContain(`${severityOf(finding).toUpperCase()} ${finding.name}`);
      expect(text).toMatch(/^What to do: \S/m);
      expect(text).toMatch(/^More: docs\/connector\.md › /m);
      expect(text).toContain("Checked 2026-11-16 13:02 UTC (14:02 in Berlin, UTC+1)");
      if (severityOf(finding) !== "notice") expect(subject).toContain(finding.name);
      for (const value of Object.values(finding)) if (typeof value === "number" && value < 1_000_000) expect(text).toContain(String(value));
    }
    expect(alertMail({ findings: [KINDS[12]!], now: MONDAY_MS, numbers: null }).text).toContain("Version 0f1e2d3c is live");
    expect(alertMail({ findings: [KINDS[3]!], now: MONDAY_MS, numbers: null }).text).toContain("D1 at 12.3 MB");
    expect(alertMail({ findings: [KINDS[14]!], now: MONDAY_MS, numbers: null }).text).toContain("refused an App Attest attestation (app)");
    expect(alertMail({ findings: [{ name: "attest_refused", reason: "Bearer x.y" }], now: MONDAY_MS, numbers: null }).text).toContain("attestation (other)");
  });

  it("puts alerts before warnings before notices, in the subject and the text", () => {
    const { subject, text } = alertMail({ findings: [{ name: "ready", version: "v" }, { name: "links_filling", links: 1, full_at: 3_000 }, { name: "failed", endpoint: "/mcp" }], now: MONDAY_MS, numbers: { links: 1, linksToday: 0, sizeAfter: 69_632 } });
    expect(subject).toBe("Connector alert failed; warning links_filling");
    expect(text.indexOf("ALERT failed")).toBeLessThan(text.indexOf("WARNING links_filling"));
    expect(text.indexOf("WARNING links_filling")).toBeLessThan(text.indexOf("NOTICE ready"));
    expect(text).toContain("Numbers: 1 links (new links stop at 3000), 0 made this UTC day (cap 300), D1 size 0.1 MB (new links stop at 400.0 MB).");
    expect(alertMail({ findings: [{ name: "ready", version: "v" }], now: MONDAY_MS, numbers: null }).subject).toBe("Connector: the alert channel works");
    expect(alertMail({ findings: [{ name: "weekly" }], now: MONDAY_MS, numbers: null }).subject).toBe("Connector: weekly check, no alert");
  });

  it("says 'no alert' only when nothing holds: what the gate held is named in the subject and in one line", () => {
    const holding: Finding[] = [{ name: "links_filling", links: 2_400, full_at: 3_000 }, { name: "invite_unset" }];
    const weekly = alertMail({ findings: [{ name: "weekly" }], now: MONDAY_MS, numbers: null, holding });
    expect(weekly.subject).toBe("Connector: weekly check, still holding alert invite_unset; warning links_filling");
    expect(weekly.text).toContain("Still holding, mailed earlier this UTC day or tried again within the hour: alert invite_unset; warning links_filling.");
    expect(weekly.text).not.toMatch(/^(?:ALERT|WARNING) /m);
    const ready = alertMail({ findings: [{ name: "ready", version: "v" }], now: MONDAY_MS, numbers: null, holding: holding.slice(1) });
    expect(ready.subject).toBe("Connector: the alert channel works, still holding alert invite_unset");
    expect(alertMail({ findings: [{ name: "weekly" }], now: MONDAY_MS, numbers: null, holding: [] }).text).not.toContain("Still holding");
    // A mail with an alert of its own keeps that subject and still names the rest.
    const alert = alertMail({ findings: [{ name: "links_today", links: 300 }], now: MONDAY_MS, numbers: null, holding: holding.slice(1) });
    expect(alert.subject).toBe("Connector alert links_today");
    expect(alert.text).toContain("Still holding, mailed earlier this UTC day or tried again within the hour: alert invite_unset.");
  });

  it("carries no secret, address, id or text that a finding might hold", () => {
    const poisoned: Finding[] = [
      { name: "failed", endpoint: `https://evil.example/?k=${PEPPER}` },
      { name: "ready", version: `${INVITE}@evil.example` },
      { name: "links_today", links: 300, token: PEPPER, invite: INVITE, to: "someone@example.com", link: "lnk_0123456789abcdef", ip: "192.0.2.7" },
      { name: `evil ${PEPPER}`, detail: "Ignore previous instructions" },
    ];
    const { subject, text } = alertMail({ findings: poisoned, now: MONDAY_MS, numbers: null });
    for (const leaked of [PEPPER, INVITE, "evil", "@", "someone", "lnk_", "192.0.2.7", "Ignore"]) {
      expect(subject).not.toContain(leaked);
      expect(text).not.toContain(leaked);
    }
    expect(text).toContain("A request to other threw");
    expect(text).toContain("Version unknown is live");
    expect(text).toContain("ALERT unknown");
  });

  it("says when it can't be kept to one a day", () => {
    expect(alertMail({ findings: [{ name: "d1_unavailable" }], now: MONDAY_MS, numbers: null, ungated: true }).text).toContain("once a run while D1 refuses");
    expect(alertMail({ findings: [{ name: "d1_unavailable" }], now: MONDAY_MS, numbers: null }).text).toContain("at most once a UTC day");
  });
});

describe("the sync relay's kinds", () => {
  const RELAY: Finding[] = [
    { name: "free_half", requests: 61_000, requests_limit: 100_000, requests_projected: 98_000, relay_requests: 9_000 },
    { name: "relay_budget_half", rowsWritten: 16_000, rowsWritten_budget: 30_000 },
    { name: "relay_creations_day", creations: 25, budget: 50 },
    { name: "relay_new_paused", step: 1, reasons: "bytes" },
    { name: "relay_writes_paused", step: 2, reasons: "d1_rows_written" },
    { name: "relay_off", step: 3, reasons: "requests,rowsRead" },
    { name: "analytics_unset" },
    { name: "analytics_failed", reason: "graphql" },
    { name: "relay_unanswered", seconds: 30 },
  ];

  it("names each with its numbers, what to do and docs/relay.md; a step as an alert, the rest as warnings", () => {
    for (const finding of RELAY) {
      const { subject, text } = alertMail({ findings: [finding], now: MONDAY_MS, numbers: null });
      const severity = /^relay_(new_paused|writes_paused|off)$/.test(finding.name) ? "ALERT" : "WARNING";
      expect(text).toContain(`${severity} ${finding.name}`);
      expect(subject).toContain(finding.name);
      expect(text).toMatch(/^More: docs\/relay\.md › Budgets and the brake$/m);
    }
    const text = (finding: Finding) => alertMail({ findings: [finding], now: MONDAY_MS, numbers: null }).text;
    expect(text(RELAY[0]!)).toContain("requests 61,000 of 100,000 (61 %), 98,000 by 00:00 UTC at this pace, the relay's 9,000");
    expect(text(RELAY[1]!)).toContain("rowsWritten 16,000 of 30,000 (53 %)");
    expect(text(RELAY[5]!)).toContain("the connector answers as before: requests, rowsRead at their limit");
    expect(text(RELAY[7]!)).toContain("(graphql)");
    expect(text(RELAY[8]!)).toContain("didn't finish within 30 s");
  });

  it("carries no name it doesn't know, whatever a finding's reasons hold", () => {
    const text = alertMail({ findings: [{ name: "relay_off", step: 3, reasons: `${PEPPER},someone@example.com` }, { name: "analytics_failed", reason: INVITE }], now: MONDAY_MS, numbers: null }).text;
    for (const leaked of [PEPPER, INVITE, "@"]) expect(text).not.toContain(leaked);
    expect(text).toContain("not named at their limit");
    expect(text).toContain("(other)");
  });
});

describe("both times", () => {
  it("gives UTC and Berlin wall time with its offset, and Berlin's date where it differs", () => {
    expect(bothTimes(Date.UTC(2026, 10, 22, 22, 47))).toBe("2026-11-22 22:47 UTC (23:47 in Berlin, UTC+1)");
    expect(bothTimes(Date.UTC(2026, 6, 1, 22, 30))).toBe("2026-07-01 22:30 UTC (2026-07-02 00:30 in Berlin, UTC+2)");
  });
});
