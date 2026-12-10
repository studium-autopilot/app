import { describe, expect, it } from "vitest";
import { UniError } from "@studium-autopilot/uni";
import { IDP_FORM, IDP_REJECTED, PLACEHOLDER, SECRET, SSO, get, html, post, redirect, rig, shibbolethRoutes, type Rig } from "./testing/fakeUniversity";

const login = () => post(SSO, `j_username=abc12345&j_password=${PLACEHOLDER}`);
const withSecret = (r: Rig) => r.hops.filter((hop) => (hop.body ?? "").includes(SECRET));

async function kindOf(work: Promise<unknown>): Promise<string | null> {
  const error = await work.then(() => null, (caught: unknown) => caught);
  return error instanceof UniError ? error.kind : null;
}

describe("the login rules in the main process, against a renderer that tries to slip past them", () => {
  it("send the stored password once when two login POSTs start at once; the second counts as unanswered", async () => {
    const r = rig(shibbolethRoutes(html(IDP_REJECTED)));
    const kinds = await Promise.all([kindOf(r.gate.text(login(), null)), kindOf(r.gate.text(login(), null))]);
    expect(withSecret(r)).toHaveLength(1);
    expect(kinds.sort()).toEqual(["blocked-host", null].sort());
    expect(r.saved().rejectedAt).not.toBeNull();
    expect(await r.watch.mayUseStored("ilias")).toBe(false);
  });

  it("read the answer whole whatever size limit the renderer asks, so a rejection can't be cut off", async () => {
    const r = rig(shibbolethRoutes(html(IDP_REJECTED)));
    const page = await r.gate.text({ ...login(), maxBytes: 16, timeoutMs: 1 }, null);
    expect(page.status).toBe(200);
    expect(r.saved().rejectedAt).not.toBeNull();
    expect(await kindOf(r.gate.text(login(), null))).toBe("blocked-host");
    expect(withSecret(r)).toHaveLength(1);
  });

  it("count an answer the renderer gave up on as unclear (24 h pause), not as no answer", async () => {
    const r = rig(shibbolethRoutes(html(IDP_REJECTED)));
    const controller = new AbortController();
    expect(await kindOf(r.gate.text(login(), controller.signal, () => controller.abort()))).toBe("aborted");
    expect(r.saved().services.ilias.pausedUntil).not.toBeNull();
    expect(await kindOf(r.gate.text(login(), null))).toBe("blocked-host");
    expect(withSecret(r)).toHaveLength(1);
  });

  it("count the login's redirect target as unclear when it isn't read, also through a download", async () => {
    const r = rig(shibbolethRoutes(redirect(`${SSO}?execution=e1s2`, 303)));
    expect((await r.gate.text(login(), null)).status).toBe(303);
    const target = { ...get(`${SSO}?execution=e1s2`), maxBytes: 1, destination: "tmp/document-sync/x.part" };
    expect(await kindOf(r.gate.download(target, null))).toBe("too-large");
    expect(r.saved().services.ilias.pausedUntil).not.toBeNull();
    expect(await r.watch.mayUseStored("ilias")).toBe(false);
  });

  it("change nothing when the login POST got no answer at all, and free the claim when no password is stored", async () => {
    const routes = shibbolethRoutes(() => {
      throw new TypeError("fetch failed");
    });
    const r = rig(routes);
    expect(await kindOf(r.gate.text(login(), null))).toBe("network");
    expect(r.saved().services.ilias.pausedUntil).toBeNull();
    expect(await r.watch.mayUseStored("ilias")).toBe(true);

    const empty = rig(shibbolethRoutes(html(IDP_FORM)), null);
    expect(await kindOf(empty.gate.text(login(), null))).toBe("blocked-host");
    expect(await kindOf(empty.gate.text(login(), null))).toBe("blocked-host");
    expect(empty.saved().services.ilias.pausedUntil).toBeNull();
    expect(empty.hops).toEqual([]);
  });
});
