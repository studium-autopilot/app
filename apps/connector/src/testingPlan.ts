/**
 * Test support for the plan inbox on D1, imported only by tests: a link whose app applies Lernplan changes (it announces decks and
 * the plan), its snapshot with the invented chapter rows an app at consent 3 uploads, `update_study_plan` as a connection calls it,
 * and the changes the app is shown.
 */
import { randomBytes } from "node:crypto";
import { sealSnapshot } from "@studium-autopilot/connector";
import { DECKS_HEADER, PLAN_HEADER } from "@studium-autopilot/connector/client";
import { withPlanRows } from "../../../packages/connector/src/plan/testing";
import {
  appCall,
  base64url,
  CLAUDE,
  connect,
  demoSnapshot,
  INVITE,
  json,
  platform,
  request,
  tokenCall,
  toolCall,
  type TestLink,
  type TestServer,
  type TestStudent,
} from "./testing";

/** The headers of an app that announced both (consent 3). */
export const PLAN_APP = { [DECKS_HEADER]: "1", [PLAN_HEADER]: "1" } as const;

/** A new link made as an app at consent 3 makes it. */
export async function linkPlanDevice(server: TestServer): Promise<TestLink> {
  const key = new Uint8Array(randomBytes(32));
  const secret = randomBytes(32).toString("base64url");
  const response = await server.connector.fetch(
    request({
      method: "POST",
      path: "/v1/link",
      headers: { "content-type": "application/json", ...PLAN_APP },
      body: JSON.stringify({ invite: INVITE, key: base64url(key), upload_secret: secret }),
    }),
  );
  if (response.status !== 201) throw new Error(`link: ${response.status} ${response.body}`);
  const body = json(response);
  return {
    id: body.link_id as string,
    key,
    credential: `${body.link_id as string}.${secret}`,
    code: body.code as string,
    app: PLAN_APP,
  };
}

/** The demo student with the invented modules S100 and B180 and their chapter rows, sealed and uploaded. */
export async function uploadPlanRows(server: TestServer, link: TestLink) {
  const sealed = await sealSnapshot(platform, link.key, link.id, withPlanRows(await demoSnapshot()));
  const response = await appCall(server, link, "PUT", "/v1/snapshot", { bytes: sealed });
  if (response.status !== 200) throw new Error(`upload: ${response.status} ${response.body}`);
}

/** A plan link with its chapter rows and one connection, acknowledged unless `fresh`. */
export async function planStudent(server: TestServer, fresh = false): Promise<TestStudent> {
  const link = await linkPlanDevice(server);
  await uploadPlanRows(server, link);
  const tokens = await connect(server, link.code);
  const grant = tokens.access_token.split(".")[0] as string;
  if (!fresh && (await appCall(server, link, "POST", `/v1/link/grant/${grant}/acknowledge`)).status !== 204)
    throw new Error("not acknowledged");
  return { link, access: tokens.access_token, refresh: tokens.refresh_token, grant };
}

/** `who` with a new access token, as a client refreshes once the clock moved past the last one's hour. */
export async function refreshed(server: TestServer, who: TestStudent): Promise<TestStudent> {
  const response = await tokenCall(server, {
    grant_type: "refresh_token",
    refresh_token: who.refresh,
    client_id: CLAUDE,
  });
  if (response.status !== 200) throw new Error(`refresh: ${response.status} ${response.body}`);
  const tokens = json(response) as { access_token: string; refresh_token: string };
  return { ...who, access: tokens.access_token, refresh: tokens.refresh_token };
}

/** `update_study_plan` as `who`: the answer's value or its error. */
export async function writePlan(server: TestServer, who: TestStudent, args: Record<string, unknown>) {
  const response = await toolCall(server, who.access, "update_study_plan", args);
  const result = json(response).result as {
    content: { text: string }[];
    structuredContent?: Record<string, unknown>;
    isError?: boolean;
  };
  const text = result.content[0]?.text ?? "";
  return {
    text,
    value: result.structuredContent,
    error: result.isError ? (JSON.parse(text).error as { code: string; message: string; retry_after?: number }) : null,
  };
}

/** What a write came to: its status, or its error's code. */
export const outcome = (answer: Awaited<ReturnType<typeof writePlan>>) =>
  (answer.value?.status as string | undefined) ?? answer.error?.code ?? "none";

export interface PlanShown {
  id: string;
  connection: string;
  sent: number;
  expires: number;
}

/** The changes the app is shown, from `GET /v1/link`. */
export const planShown = async (server: TestServer, link: TestLink) =>
  json(await appCall(server, link, "GET", "/v1/link")).plan as PlanShown[] | undefined;

/** The `i`th of 255 different changes (so none is a resend): S100's chapters ticked whose bit is set in `i + 1`. */
export function tick(i: number) {
  const chapters = Array.from({ length: 8 }, (_, bit) => (((i + 1) >> bit) & 1 ? String(bit + 1) : "")).filter(Boolean);
  return { module: "S100", understood: chapters.join(", ") };
}
