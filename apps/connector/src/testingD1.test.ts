/**
 * The tests' D1 bridge (`testingD1.ts`) answers as Miniflare's own D1 binding does, on the same database: rows, meta, the values
 * D1 refuses, errors and a batch's rollback. Each case runs through both and the answers are compared.
 */
import { convertV4MiniflareOptions, Miniflare } from "miniflare";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { D1Database } from "./d1Store";
import { bridgedD1, D1_EXECUTOR } from "./testingD1";

let mf: Miniflare;
let both: { bridged: D1Database; binding: D1Database };
beforeAll(async () => {
  mf = new Miniflare(convertV4MiniflareOptions({ modules: true, script: D1_EXECUTOR, d1Databases: ["DB"], compatibilityDate: "2026-10-15" }));
  both = { bridged: bridgedD1(mf), binding: (await mf.getD1Database("DB")) as unknown as D1Database };
  await both.binding.prepare("CREATE TABLE t (id TEXT PRIMARY KEY, n INTEGER, b BLOB)").run();
});
afterAll(() => mf.dispose());

/** Meta that differs from one call to the next: the timings, and the rowid the other's insert took. */
const VOLATILE = new Set(["duration", "timings", "last_row_id"]);

/**
 * What `run` gives through each (its rows tagged apart, the tag masked), an error as its message. D1 quotes a refused value in its
 * message as the value's text, which a value that crossed as JSON no longer has: the quote is left out.
 */
async function through(run: (db: D1Database, tag: string) => Promise<unknown>) {
  const answer = async (db: D1Database, tag: string) => {
    try {
      const json = JSON.stringify(await run(db, tag), (key, value) => (VOLATILE.has(key) ? undefined : value)) ?? "null";
      return { ok: JSON.parse(json.replaceAll(tag, "<tag>")) as unknown };
    } catch (error) {
      return { error: (error as Error).message.replaceAll(tag, "<tag>").replace(/ for value '.*'$/s, "") };
    }
  };
  return { bridged: await answer(both.bridged, "row-bridged"), binding: await answer(both.binding, "row-binding") };
}

const same = async (run: (db: D1Database, tag: string) => Promise<unknown>) => {
  const { bridged, binding } = await through(run);
  expect(bridged).toEqual(binding);
  return bridged;
};

describe("the tests' D1 bridge", () => {
  it("writes and reads rows as the binding does, meta included", async () => {
    const insert = await same((db, tag) => db.prepare("INSERT INTO t (id, n) VALUES (?, ?)").bind(`${tag}-1`, 2 ** 40).run());
    expect(insert).toMatchObject({ ok: { meta: { changes: 1 } } });
    await same((db, tag) => db.prepare("SELECT n FROM t WHERE id = ?").bind(`${tag}-1`).first());
    await same((db, tag) => db.prepare("SELECT id, n FROM t WHERE id LIKE ? ORDER BY id").bind(`${tag}-%`).all());
    await same((db, tag) => db.prepare("SELECT * FROM t WHERE id = ?").bind(`${tag}-none`).first());
  });

  it("refuses at bind, not at await, what the binding refuses there, with its message", () => {
    for (const value of [undefined, 1n, { a: 1 }, new Date(0), [300], ["a"]]) {
      const thrown = Object.fromEntries(Object.entries(both).map(([name, db]) => {
        const statement = db.prepare("SELECT ? AS v");
        try {
          statement.bind(value);
          return [name, null];
        } catch (error) {
          return [name, (error as Error).message];
        }
      }));
      // The quoted value is its text, which for a Date depends on the time zone: workerd's is UTC.
      const unquoted = (message: string) => message.replace(/ for value '.*'$/s, "");
      const refusal = expect.stringMatching(/^D1_TYPE_ERROR: Type '\w+' not supported for value '/);
      expect(thrown, String(value)).toEqual({ bridged: refusal, binding: refusal });
      expect(unquoted(thrown.bridged!)).toBe(unquoted(thrown.binding!));
    }
  });

  it("binds bytes as the binding does: a buffer's bytes, a typed array's elements cut to bytes, an array of bytes", async () => {
    for (const value of [new ArrayBuffer(2), new Uint8Array([9, 8, 7]).subarray(1), new Int16Array([300, -2]), new Float32Array([1.5]), new DataView(new ArrayBuffer(2)), [0, 255]]) {
      expect(await same((db) => db.prepare("SELECT typeof(?1) AS t, hex(?1) AS h").bind(value).first())).toMatchObject({ ok: { t: "blob" } });
    }
    await same((db) => db.prepare("SELECT typeof(?1) AS t, ?1 AS v").bind(Infinity).first());
  });

  it("refuses a missing parameter as the binding does, and a constraint's error", async () => {
    expect((await same((db) => db.prepare("SELECT ?1 + ?2 AS s").bind(1).first())).error).toMatch(/Wrong number of parameter bindings/);
    await same((db, tag) => db.prepare("INSERT INTO t (id) VALUES (?)").bind(`${tag}-3`).run());
    expect((await same((db, tag) => db.prepare("INSERT INTO t (id) VALUES (?)").bind(`${tag}-3`).run())).error).toMatch(/UNIQUE/);
    expect((await same((db) => db.prepare("SELECT * FROM nowhere").all())).error).toMatch(/no such table/);
  });

  it("keeps bytes, and rolls a batch back when one of its statements fails", async () => {
    const bytes = new Uint8Array([0, 1, 254, 255]);
    await same((db, tag) => db.prepare("INSERT INTO t (id, b) VALUES (?, ?)").bind(`${tag}-4`, bytes).run());
    const read = await through((db, tag) => db.prepare("SELECT b FROM t WHERE id = ?").bind(`${tag}-4`).first<{ b: ArrayBuffer }>().then((row) => [...new Uint8Array(row!.b)]));
    expect(read).toEqual({ bridged: { ok: [0, 1, 254, 255] }, binding: { ok: [0, 1, 254, 255] } });
    const batch = (db: D1Database, tag: string) =>
      db.batch([db.prepare("INSERT INTO t (id) VALUES (?)").bind(`${tag}-5`), db.prepare("INSERT INTO t (id) VALUES (?)").bind(`${tag}-4`)]);
    expect((await same(batch)).error).toMatch(/UNIQUE/);
    expect(await same((db, tag) => db.prepare("SELECT COUNT(*) AS n FROM t WHERE id = ?").bind(`${tag}-5`).first())).toEqual({ ok: { n: 0 } });
    const fine = await same((db, tag) => db.batch([db.prepare("INSERT INTO t (id) VALUES (?)").bind(`${tag}-6`), db.prepare("DELETE FROM t WHERE id = ?").bind(`${tag}-6`)]));
    expect(fine).toMatchObject({ ok: [{ meta: { changes: 1 } }, { meta: { changes: 1 } }] });
  });
});
