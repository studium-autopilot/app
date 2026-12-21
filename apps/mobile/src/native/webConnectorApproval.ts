/**
 * Web harness only: the stand-in connector's approvals (`webConnector.ts`), so the approval sheet (`/ki-bestaetigen`) can be shot
 * in every state. The token names the state (`webApprovalToken`): `web` claude.ai; `local` a program on the computer from
 * claude.ai; `to` claude.ai whose access goes to claude.com; `full` claude.ai with every place of the link taken; `expired` and
 * `answered` as the server refuses them. Any other token is none the server made (400). As the server answers: a request is
 * answered once, and Ja lists claude.ai as new 4 s later, as a typed code does (`webConnector.ts` › `lookAtLink`).
 */
import type { ApprovableKind } from "@studium-autopilot/connector/client";

export type WebApprovalState = "web" | "local" | "to" | "full" | "expired" | "answered";
export const WEB_APPROVAL_STATES: readonly WebApprovalState[] = ["web", "local", "to", "full", "expired", "answered"];

/** The token of `state`: the length and alphabet of a real one, never one the server could have made. */
export const webApprovalToken = (state: WebApprovalState): string => `webApproval-${state}-`.padEnd(64, "x");

const json = (status: number, body: unknown) => ({
  status,
  body: JSON.stringify(body),
  retryAfter: status === 429 ? 3_600 : null,
});

/** What the stand-in knows of the link that answers. */
export interface ApprovingLink {
  /** A code was issued (or a sign-in approved) then: the next look 4 s later finds claude.ai. */
  pairedAt: number | null;
  connections: readonly unknown[];
}

/** Every student's places for connections (`MAX_GRANTS`). */
const PLACES = 3;
const TEN_MINUTES = 10 * 60_000;

export function webApprovals() {
  const answered = new Set<string>();
  return {
    /** `POST /v1/link/approval` and `/answer`; null for any other route. */
    answer(route: string, body: unknown, link: ApprovingLink, now: number) {
      if (route !== "POST /v1/link/approval" && route !== "POST /v1/link/approval/answer") return null;
      let sent: { token?: unknown; answer?: unknown } = {};
      try {
        sent = typeof body === "string" ? (JSON.parse(body) as typeof sent) : {};
      } catch {
        return json(400, { error: "invalid_request" });
      }
      const state = WEB_APPROVAL_STATES.find((one) => webApprovalToken(one) === sent.token);
      if (state === undefined) return json(400, { error: "invalid_request" });
      if (state === "expired") return json(410, { error: "expired" });
      if (state === "answered" || answered.has(state)) return json(409, { error: "answered" });
      const full = state === "full" || link.connections.length >= PLACES;
      if (route === "POST /v1/link/approval") {
        const kind: ApprovableKind = state === "local" ? "local" : "web";
        return json(200, {
          client: "claude.ai",
          kind,
          to: state === "to" ? "claude.com" : null,
          expires_at: now + TEN_MINUTES,
          max_connections: PLACES,
          full,
        });
      }
      if (sent.answer === "yes" && full) return json(409, { error: "full" });
      answered.add(state);
      if (sent.answer === "yes") link.pairedAt = now;
      return { status: 204, body: "", retryAfter: null };
    },
  };
}
