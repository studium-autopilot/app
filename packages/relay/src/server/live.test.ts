import { describe, expect, it } from "vitest";
import { LIVE_REMOVED, LIVE_REPLACED, liveMessageOf } from "../live";
import {
  fakeRelay,
  inviteSpace,
  joinSpace,
  newPathId,
  putFile,
  sealedBytes,
  type FakeLiveEnd,
  type FakeRelay,
  type Member,
} from "../testing/fake";

async function listen(relay: FakeRelay, member: Member) {
  const { end, status } = await relay.connectLive(member.authorization);
  const heard: unknown[] = [];
  const closed: number[] = [];
  const socket = end as FakeLiveEnd;
  if (socket) {
    socket.onmessage = (text) => {
      const word = liveMessageOf(text);
      heard.push(word.kind === "message" ? word.message : text);
    };
    socket.onclose = (code) => void closed.push(code);
  }
  await relay.settled();
  return { status, heard, closed, socket, last: () => heard.at(-1) };
}
const put = async (relay: FakeRelay, member: Member) => {
  const answer = await putFile(relay.fetch, relay.origin, member, newPathId(), sealedBytes(1), 29 + 4096);
  const body = (await answer.json()) as { list_seq: number; left: number };
  await relay.settled();
  await Promise.resolve();
  return body;
};

describe("the live channel", () => {
  it("tells the other open devices of a change, never the one that made it nor another space's", async () => {
    const relay = await fakeRelay();
    const phone = await inviteSpace(relay.fetch, relay.origin, relay.invite);
    const pc = await joinSpace(relay.fetch, relay.origin, phone);
    const stranger = await inviteSpace(relay.fetch, relay.origin, relay.invite);
    const [onPhone, onPc, elsewhere] = [
      await listen(relay, phone),
      await listen(relay, pc),
      await listen(relay, stranger),
    ];
    expect(onPhone.heard).toEqual([{ seq: expect.any(Number), others: 0 }, { others: 1 }]);
    expect(onPc.last()).toMatchObject({ others: 1 });
    const before = onPhone.heard.length;
    const { list_seq } = await put(relay, phone);
    expect(onPc.last()).toEqual({ seq: list_seq });
    expect([onPhone.heard.length, elsewhere.heard.length]).toEqual([before, 1]);
    onPc.socket.close();
    await Promise.resolve();
    expect(onPhone.last()).toEqual({ others: 0 });
  });

  it("keeps one socket a device, and closes a removed device's and a deleted space's", async () => {
    const relay = await fakeRelay();
    const phone = await inviteSpace(relay.fetch, relay.origin, relay.invite);
    const pc = await joinSpace(relay.fetch, relay.origin, phone);
    const old = await listen(relay, pc);
    const onPc = await listen(relay, pc);
    expect([old.closed, relay.live.open(phone.space)]).toEqual([[LIVE_REPLACED], [pc.slot]]);
    const onPhone = await listen(relay, phone);
    const headers = { authorization: phone.authorization };
    await relay.fetch(`${relay.origin}/v1/sync/devices/${pc.slot}`, { method: "DELETE", headers });
    await relay.settled();
    await Promise.resolve();
    expect([onPc.closed, (await listen(relay, pc)).status]).toEqual([[LIVE_REMOVED], 401]);
    await relay.fetch(`${relay.origin}/v1/sync/space`, { method: "DELETE", headers });
    await relay.settled();
    await Promise.resolve();
    expect(onPhone.closed).toEqual([LIVE_REMOVED]);
  });

  it("ends the lines of a space the janitor deletes", async () => {
    const relay = await fakeRelay();
    const lone = await listen(relay, await inviteSpace(relay.fetch, relay.origin, relay.invite));
    relay.advance(8 * 86_400_000);
    await relay.cron(true, { statements: 45, rowsWritten: 1_000 });
    await Promise.resolve();
    expect(lone.closed).toEqual([LIVE_REMOVED]);
  });

  it("answers 404 where the server has none, 426 without the upgrade, and a PUT says how many are left today", async () => {
    const without = await fakeRelay({ noLive: true });
    const lone = await inviteSpace(without.fetch, without.origin, without.invite);
    expect((await without.connectLive(lone.authorization)).status).toBe(404);
    const relay = await fakeRelay();
    const phone = await inviteSpace(relay.fetch, relay.origin, relay.invite);
    const plain = await relay.fetch(`${relay.origin}/v1/sync/live`, {
      headers: { authorization: phone.authorization },
    });
    expect(plain.status).toBe(426);
    const [first, second] = [await put(relay, phone), await put(relay, phone)];
    expect(first.left - second.left).toBe(1);
  });
});
