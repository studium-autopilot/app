/**
 * `get_document` on D1 and R2 (docs/connector.md › Files): offered only to a link with a text pack whose app registered for file
 * requests; a call writes the request sealed, wakes the phone with the request's id alone, waits while the device lists, opens and
 * uploads, and answers with the file as an embedded resource; a copy serves the same file within its hour without a push; every
 * way the file doesn't come is a result with its reason and what to do, never the ILIAS address, at once where waiting can't help.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FILES_HEADER } from "@studium-autopilot/connector/client";

import { TEXT_SOURCES } from "../../../packages/connector/src/text/testing";
import type { D1Database } from "./d1Store";
import type { R2BucketLike } from "./r2Packs";
import { appCall, json, mcpCall, testDatabase } from "./testing";

import {
  deviceAnswers,
  deviceFile,
  fileOf,
  fileServer,
  fileStudent,
  getDocument,
  listed,
  refreshed,
} from "./testingFiles";

const HOUR_MS = 3_600_000;

let db: D1Database;
let texts: R2BucketLike;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db, texts, dispose } = await testDatabase()));
afterAll(() => dispose());

const toolNames = async (world: ReturnType<typeof fileServer>, access: string) =>
  (
    json(await mcpCall(world.server, access, { jsonrpc: "2.0", id: 1, method: "tools/list" })).result as {
      tools: { name: string }[];
    }
  ).tools.map((tool) => tool.name);

describe("which links are offered get_document", () => {
  it("one with a text pack whose app registered, last; without the registration, the text tier as it was", async () => {
    const world = fileServer(db, texts);
    const student = await fileStudent(world.server);
    const names = await toolNames(world, student.access);
    expect(names.at(-1)).toBe("get_document");
    expect(names.slice(-3, -1)).toEqual(["search_documents", "read_document"]);
    // The app's call without the announcement (a build without files) ends the registration: the tool goes.
    expect(
      (await appCall(world.server, student.link, "GET", "/v1/link", { headers: { [FILES_HEADER]: "0" } })).status,
    ).toBe(200);
    expect(await toolNames(world, student.access)).toEqual(names.slice(0, -1));
  });

  it("not on a server without the R2 bucket, nor without a text pack", async () => {
    const world = fileServer(db, texts);
    const student = await fileStudent(world.server);
    expect((await appCall(world.server, student.link, "DELETE", "/v1/text")).status).toBe(204);
    expect(await toolNames(world, student.access)).not.toContain("get_document");
  });
});

describe("a file from the phone", () => {
  it("wakes the phone with the request's id and who asks only, waits for its upload and answers with the file", async () => {
    const world = fileServer(db, texts);
    const student = await fileStudent(world.server);
    const sent = deviceFile(60_000);
    world.during.act = async () => void (await deviceAnswers(world.server, student.link, { file: sent }));
    const askedAt = world.server.now();
    const { result, error } = await getDocument(world.server, student, { document: "9001", pages: "2-3" });
    expect(error).toBeNull();
    // The wake-up as the pusher got it, whole: no document, course or page.
    expect(world.pushes).toEqual([
      {
        target: { kind: "apns", token: "ab".repeat(32), sandbox: false },
        id: expect.stringMatching(/^[A-Za-z0-9_-]{22}$/),
        assistant: { kind: "web", host: "claude.ai" },
        expiresAt: askedAt + HOUR_MS,
      },
    ]);
    expect(fileOf(result)).toEqual(sent.file);
    expect(result.content[1]).toMatchObject({
      type: "resource",
      resource: { uri: "studium-autopilot://document/9001?pages=2-3", mimeType: "application/pdf" },
    });
    expect(result.structuredContent).toMatchObject({
      document: "9001",
      title: TEXT_SOURCES[0]?.title,
      name: "Testfolien 3.pdf",
      type: "application/pdf",
      bytes: 60_000,
      range: "2-3",
    });
    expect(JSON.parse(result.content[0]?.text as string)).toEqual(result.structuredContent);
    // The first look found it: the device answered during the first pause.
    expect(world.sleeps).toEqual([500]);
  });

  it("the device opens what was asked: the document and its pages, nothing else", async () => {
    const world = fileServer(db, texts);
    const student = await fileStudent(world.server);
    let seen: unknown = null;
    world.during.act = async () => void (seen ??= (await listed(world.server, student.link))[0]?.opened);
    await getDocument(world.server, student, { document: "9002", pages: "2" });
    expect(seen).toEqual({ kind: "ok", request: { document: "9002", pages: [2, 2] } });
  });

  it("takes the upload after the wait too: five minutes on, it lands, and the next call answers from its copy without a push", async () => {
    const world = fileServer(db, texts);
    const student = await fileStudent(world.server);
    expect((await getDocument(world.server, student)).error?.reason).toBe("pending_tap");
    world.server.advance(5 * 60_000);
    const sent = deviceFile(40_000);
    expect((await deviceAnswers(world.server, student.link, { file: sent })).map((answer) => answer.status)).toEqual([
      200,
    ]);
    const { result, error } = await getDocument(world.server, student);
    expect([error, world.pushes.length]).toEqual([null, 1]);
    expect(fileOf(result)).toEqual(sent.file);
  });

  it("serves the same file again within its hour without a push, and asks again after it", async () => {
    const world = fileServer(db, texts);
    let student = await fileStudent(world.server);
    world.during.act = async () => void (await deviceAnswers(world.server, student.link));
    expect((await getDocument(world.server, student)).error).toBeNull();
    world.during.act = async () => undefined;
    world.server.advance(HOUR_MS - 60_000);
    student = await refreshed(world.server, student);
    const again = await getDocument(world.server, student);
    expect([again.error, world.pushes.length]).toEqual([null, 1]);
    world.server.advance(60_000);
    world.during.act = async () => void (await deviceAnswers(world.server, student.link));
    expect((await getDocument(world.server, student)).error).toBeNull();
    expect(world.pushes).toHaveLength(2);
  });

  it("an image goes as image content", async () => {
    const world = fileServer(db, texts);
    const student = await fileStudent(world.server);
    const image = {
      about: { name: "Folie.png", type: "image/png" as const, bytes: 3, pages: null },
      file: new Uint8Array([1, 2, 3]),
    };
    world.during.act = async () => void (await deviceAnswers(world.server, student.link, { file: image }));
    const { result } = await getDocument(world.server, student);
    expect(result.content[1]).toEqual({ type: "image", data: "AQID", mimeType: "image/png" });
  });
});
