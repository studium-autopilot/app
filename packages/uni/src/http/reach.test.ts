import { describe, expect, it } from "vitest";
import { ILIAS_ORIGIN, LIMITS } from "../config";
import { UniError } from "../errors";
import { fakeSession, redirect, type FakeReply } from "./fakeTransport";
import { askIliasReach } from "./reach";

const ask = async (answer: () => FakeReply) => {
  const { session, transport } = fakeSession(answer, "ilias");
  return { reach: await askIliasReach(session), sent: transport.sent };
};
const fails = (kind: "network" | "timeout", status?: number) => () => {
  throw new UniError(kind, status === undefined ? {} : { status });
};

describe("whether ILIAS answers", () => {
  it("is open for any answer, and asks once, without a form, a login or a hop further", async () => {
    for (const reply of [{ status: 200 }, { status: 404 }, { status: 503 }, redirect("/login.php")]) {
      const { reach, sent } = await ask(() => reply);
      expect(reach).toBe("open");
      expect(sent).toMatchObject([{ method: "GET", url: `${ILIAS_ORIGIN}/robots.txt`, body: null, cookies: "" }]);
    }
    expect((await ask(() => ({ body: "x".repeat(LIMITS.probeMaxBytes + 1) }))).reach).toBe("open");
  });

  it("sends no cookie of an earlier visit and keeps none", async () => {
    const { session, transport } = fakeSession(() => ({ headers: { "set-cookie": "PHPSESSID=abc; path=/" } }), "ilias");
    await session.fetchPage({ url: `${ILIAS_ORIGIN}/login.php` });
    await askIliasReach(session);
    await session.fetchPage({ url: `${ILIAS_ORIGIN}/login.php` });
    expect(transport.sent.map(({ cookies }) => cookies)).toEqual(["", "", "PHPSESSID=abc"]);
  });

  it("tells silence from no connection, without a second request", async () => {
    const outside = await ask(fails("timeout"));
    const offline = await ask(fails("network"));
    expect([outside.reach, offline.reach]).toEqual(["outside", "offline"]);
    expect([outside.sent.length, offline.sent.length]).toEqual([1, 1]);
    expect((await ask(fails("timeout", 200))).reach).toBe("open");
  });
});
