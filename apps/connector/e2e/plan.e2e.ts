/**
 * The end-to-end step `plan` (E2E_STEP=plan, between `pair` and `revoke` of `local.e2e.ts`, which says how to run them): a further
 * client on the link `pair` made as 1.0.0 does isn't offered update_study_plan. The app announces decks and the plan (consent 3)
 * and uploads the demo student with the invented chapter rows an app at consent 3 sends; the client changes the Lernplan. The app
 * sees nothing while that connection is new, then the change, which opens with K into exactly what was sent; DELETE takes it (204,
 * then 404); a change sent again goes with Trennen. Nothing secret is printed.
 */
import { describe, expect, it } from "vitest";
import { sealSnapshot } from "@studium-autopilot/connector";
import { DECKS_HEADER, openPlanChange, PLAN_HEADER } from "@studium-autopilot/connector/client";
import { demoAgentSnapshot, type DemoCentralFiles } from "@studium-autopilot/connector/demo";
import { systemClock } from "@studium-autopilot/core";
import angebote from "@studium-autopilot/demo/data/central-v1/angebote.json?raw";
import quellen from "@studium-autopilot/demo/data/central-v1/quellen.json?raw";
import semester from "@studium-autopilot/demo/data/central-v1/semester.json?raw";
import termine from "@studium-autopilot/demo/data/central-v1/termine.json?raw";
import veranstaltungen from "@studium-autopilot/demo/data/central-v1/veranstaltungen.json?raw";
import { withPlanRows } from "../../../packages/connector/src/plan/testing";
import { appCaller, BASE, newConnection, platform, readState, STEP } from "./e2eClient";

const CENTRAL: DemoCentralFiles = {
  "termine.json": JSON.parse(termine),
  "veranstaltungen.json": JSON.parse(veranstaltungen),
  "semester.json": JSON.parse(semester),
  "angebote.json": JSON.parse(angebote),
  "quellen.json": JSON.parse(quellen),
};
const ANNOUNCED = { [DECKS_HEADER]: "1", [PLAN_HEADER]: "1" };

describe.runIf(STEP === "plan")("plan", () => {
  it("offers update_study_plan once the app announced the plan; a change waits unseen while new, opens with K, is taken, ends with Trennen", async () => {
    const state = readState();
    const linkId = state.credential.split(".")[0] ?? "";
    const key = new Uint8Array(Buffer.from(state.key, "base64url"));
    let app = appCaller(state);
    const { grant, mcp, tools } = await newConnection(state);
    const write = async (args: Record<string, unknown>) => {
      const result = (await mcp("tools/call", { name: "update_study_plan", arguments: args })) as {
        isError?: boolean;
        structuredContent?: { status: string };
        content: { text: string }[];
      };
      return result.isError
        ? { error: (JSON.parse(result.content[0]?.text ?? "{}") as { error: { code: string; message: string } }).error }
        : { status: result.structuredContent?.status };
    };
    const changes = async () =>
      ((await (await app("GET", "/v1/link")).json()) as { plan?: { id: string; connection: string }[] }).plan;

    // `pair` linked as 1.0.0 does: no announcement, so no update_study_plan, and the link's answers carry no plan.
    const before = await tools();
    const unknown = await write({ share: 60 });
    console.log(
      `before the app announced the plan: ${before.length} tools, update_study_plan ${unknown.error?.message}`,
    );
    expect(before).not.toContain("update_study_plan");
    expect(unknown.error).toMatchObject({ code: "invalid_argument", message: 'There is no tool "update_study_plan".' });
    expect(await changes()).toBeUndefined();
    app = appCaller(state, ANNOUNCED);
    expect((await app("GET", "/v1/link")).status).toBe(200);
    const after = await tools();
    console.log(`after: ${after.length} tools, ${after.slice(-2).join(" and ")} last`);
    expect(after.slice(-2)).toEqual(["send_flashcards", "update_study_plan"]);

    // The chapter rows an app at consent 3 uploads; `pair`'s upload may be less than a minute old.
    const sealed = await sealSnapshot(
      platform,
      key,
      linkId,
      withPlanRows(await demoAgentSnapshot(systemClock, CENTRAL)),
    );
    const upload = () =>
      fetch(`${BASE}/v1/snapshot`, {
        method: "PUT",
        headers: {
          authorization: `Bearer ${state.credential}`,
          "content-type": "application/octet-stream",
          ...ANNOUNCED,
        },
        body: new Blob([new Uint8Array(sealed)]),
      });
    let uploaded = await upload();
    if (uploaded.status === 429) {
      await new Promise((done) => setTimeout(done, Number(uploaded.headers.get("retry-after") ?? "60") * 1000));
      uploaded = await upload();
    }
    expect(uploaded.status).toBe(200);

    expect(await write({ module: "S100", understood: "3.2, 4", not_understood: "1", share: 70 })).toEqual({
      status: "queued",
    });
    const unseen = await changes();
    console.log(`while the connection is new: ${unseen?.length} changes listed`);
    expect(unseen).toEqual([]);

    expect((await app("POST", `/v1/link/grant/${grant}/acknowledge`)).status).toBe(204);
    const [listed] = (await changes()) ?? [];
    expect(listed?.connection).toBe(grant);
    const got = (await (await app("GET", `/v1/plan/${listed?.id}`)).json()) as { sealed: string };
    const opened = await openPlanChange(
      platform,
      key,
      linkId,
      listed?.id ?? "",
      new Uint8Array(Buffer.from(got.sealed, "base64url")),
    );
    if (opened.kind !== "ok") throw new Error(`the change didn't open: ${opened.kind}`);
    console.log(
      `acknowledged: 1 change listed, ${got.sealed.length} characters sealed, opened with K: ${opened.change.understood?.length} ticked`,
    );
    expect(opened.change).toEqual({
      v: 1,
      module: "S100",
      semester: "WS 2026/27",
      understood: ["3/3.2", "4"],
      notUnderstood: ["1"],
      share: 70,
    });

    const statuses = [
      (await app("DELETE", `/v1/plan/${listed?.id}`)).status,
      (await app("DELETE", `/v1/plan/${listed?.id}`)).status,
    ];
    console.log(`applied: DELETE ${statuses.join(", then ")}`);
    expect(statuses).toEqual([204, 404]);

    expect(await write({ module: "B180", understood: "m4q8" })).toEqual({ status: "queued" });
    const [last] = (await changes()) ?? [];
    expect((await app("DELETE", `/v1/link/grant/${grant}`)).status).toBe(204);
    const gone = (await app("GET", `/v1/plan/${last?.id}`)).status;
    console.log(`after Trennen: GET the change ${gone}, ${(await changes())?.length} changes listed`);
    expect(gone).toBe(404);
    expect(await changes()).toEqual([]);
  });
});
