/** Notes stay on the student's server, and in its list, whatever becomes of their file in the app's folder. */
import { mkdirSync, renameSync, rmSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { DEMO_REFRESH_TEST_MS } from "./testing/connectorStore";
import { closeStores, copied, held, named, pdfs, refreshed } from "./testing/mirrorCopied";
import { until } from "./testing/until";

vi.setConfig({ testTimeout: DEMO_REFRESH_TEST_MS, hookTimeout: DEMO_REFRESH_TEST_MS });
afterEach(closeStores);

it.each(["moves the file", "renames the file", "moves its folder", "deletes the file"])(
  "keeps them, named once, when the student %s, and puts it back (bug: they went with the file)",
  async (does) => {
    const { env, store, state, server, documents, annotated, notes } = await copied();
    const aside = join(env.root, "Aside");
    mkdirSync(aside);
    const [from, to] = {
      "moves the file": [annotated, join(documents, basename(annotated))],
      "renames the file": [annotated, annotated.replace(/\.pdf$/, " (gelernt).pdf")],
      "moves its folder": [dirname(annotated), join(documents, "Abgelegt")],
      "deletes the file": [annotated, join(aside, basename(annotated))],
    }[does] as [string, string];
    await until(() => renameSync(from, to));
    for (let i = 0; i < 2; i++) await refreshed(store, state);
    const stays = () => {
      expect(held(server, notes)).toBe("the student's notes");
      expect(named(server).filter((sha) => sha === notes)).toHaveLength(1);
    };
    stays();
    const asked = server.requests.length;
    await refreshed(store, state);
    expect(server.requests).toHaveLength(asked);

    await until(() => renameSync(to, from));
    for (let i = 0; i < 2; i++) await refreshed(store, state);
    stays();
    expect(server.requests.slice(asked).filter((one) => /^PUT .*blobs/.test(one))).toEqual([]);
  },
);

it("takes a deleted file without notes off, as ILIAS has it", async () => {
  const { store, state, server, documents, before } = await copied();
  const plain = before.manifest?.files.find((file) => !file.edited && file.path.endsWith(".pdf"));
  rmSync(pdfs(documents).find((file) => basename(file) === basename(plain?.path ?? "")) ?? "");
  await refreshed(store, state);
  expect(named(server)).toHaveLength((before.manifest?.files.length ?? 0) - 1);
  expect(named(server)).not.toContain(plain?.sha256);
});
