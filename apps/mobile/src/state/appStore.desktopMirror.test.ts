/**
 * The Windows app's way to the student's server: a new address waits for their yes, and the server loses a version only once the
 * newer one is there whole, also when the connection breaks (the rule of `mirrorKeep.ts`, here over the bridge).
 */
import { writeFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import { MIRROR_FOLDER, desktopMirrorFetch, mirrorHttp, type MirrorFetch } from "../native/mirrorHttp";
import { DEMO_REFRESH_TEST_MS } from "./testing/connectorStore";
import { closeStores, copied, refreshed, shaOf } from "./testing/mirrorCopied";
import { LOGIN, onServer } from "./testing/mirrorStore";

vi.setConfig({ testTimeout: DEMO_REFRESH_TEST_MS, hookTimeout: DEMO_REFRESH_TEST_MS });
afterEach(closeStores);

/** The main process as `apps/desktop/src/main/ownServer.ts` answers; its own tests hold it to that. */
function overBridge(asked: string[], answer: () => boolean) {
  return (fetch: MirrorFetch) => ({
    fetch: desktopMirrorFetch({
      confirm: async () => false,
      abort: async () => undefined,
      send: async (_id, { method, url, headers, body }) => {
        const at = url.lastIndexOf(`/${MIRROR_FOLDER}`) + 1;
        const http = mirrorHttp(url.slice(0, at), async () => headers.authorization ?? null, fetch);
        return http({ method, path: url.slice(at + MIRROR_FOLDER.length), ...(body !== undefined ? { body } : {}) });
      },
    }),
    confirm: async (address: string) => (asked.push(address), answer()),
  });
}

it("keeps the older notes on the server until the newer ones are there whole", async () => {
  const asked: string[] = [];
  const { store, state, server, annotated, notes } = await copied({ over: overBridge(asked, () => true) });
  expect(asked).toEqual([LOGIN.address]);
  expect(onServer(server).blobs).toContain(notes);

  writeFileSync(annotated, "the student's notes, and more of them");
  const more = shaOf("the student's notes, and more of them");
  state.cutsUpload = "lost";
  await refreshed(store, state);
  expect(onServer(server).blobs).toContain(notes);

  await refreshed(store, state);
  const { blobs, manifest } = onServer(server);
  expect(new TextDecoder().decode(server.files.get(`${MIRROR_FOLDER}blobs/${more}`))).toMatch(/more of them$/);
  expect(blobs).not.toContain(notes);
  expect(new Set(manifest?.files.map((file) => file.sha256))).toEqual(new Set(blobs));
});

it("stores and sends nothing when the student doesn't confirm the address", async () => {
  let agrees = true;
  const { store, server } = await copied({ over: overBridge([], () => agrees) });
  const before = server.requests.length;
  agrees = false;
  const other = { ...LOGIN, address: "https://other.example.org/" };
  expect(await store.actions.mirror.checkMirrorLogin(other)).toBe("declined");
  expect(await store.actions.mirror.enableMirror(other)).toBe("declined");
  expect(server.requests).toHaveLength(before);
  expect(store.getSnapshot().mirror.address).toBe(LOGIN.address);
});
