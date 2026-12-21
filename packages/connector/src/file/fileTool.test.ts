/**
 * `get_document` as the MCP endpoint offers and answers it (docs/connector.md › Files): last, after the text tools, only for an
 * access with a file access, every other list byte for byte as it was; the file written into the answer in its pieces, in both
 * eras, as an embedded resource (an image as image content), its text and `structuredContent` under the byte cap while the file
 * alone may pass it; every way the file doesn't come a result with its reason and what to do, never an empty one nor the
 * document's ILIAS address in the file's place.
 */
import { describe, expect, it } from "vitest";
import { base64Ascii } from "../bytes";
import { rpcFileResult } from "../mcp/protocol";
import { bodyText, callTool, errorOf, request, testHandler } from "../testing";
import { textLoad, TEXT_SOURCES } from "../text/testing";
import { MAX_RESULT_BYTES, utf8Length } from "../tools/result";
import type { FileAccess, FileFetch } from "./fileAccess";
import type { FileRequest } from "./requestBlob";
import { withMeanwhile } from "./fileText";
import { readPages } from "./fileTool";
import { testFile } from "./testing";

type Handle = Awaited<ReturnType<typeof testHandler>>["handle"];

/** A file access that answers `answer` and records what it was asked. */
function stubFile(answer: FileFetch | (() => FileFetch)) {
  const asked: FileRequest[] = [];
  const file: FileAccess = {
    fetch: async (request) => (asked.push(request), typeof answer === "function" ? answer() : answer),
  };
  return { file, asked };
}

/** A file of `length` bytes as the access hands it on: its base64 in chunks of 3 × 1,000 bytes. */
function served(
  length: number,
  type: "application/pdf" | "image/png" = "application/pdf",
): Extract<FileFetch, { kind: "file" }> & { bytes: Uint8Array } {
  const { file } = testFile(length);
  const base64: Uint8Array[] = [];
  for (let at = 0; at < length; at += 3_000) base64.push(base64Ascii(file.subarray(at, at + 3_000)));
  return {
    kind: "file",
    about: { name: "Testfolien 3.pdf", type, bytes: length, pages: 4 },
    base64,
    storedAt: Date.UTC(2026, 10, 16, 13, 2),
    mark: "file-0123456789abcdefghijkl",
    bytes: file,
  };
}

const listOf = async (handle: Handle) => {
  const response = await handle(
    request({
      headers: { authorization: "Bearer test", "mcp-protocol-version": "2025-06-18" },
      body: { jsonrpc: "2.0", id: 1, method: "tools/list", params: {} },
    }),
  );
  return (JSON.parse(response.body) as { result: { tools: { name: string }[] } }).result.tools;
};

describe("the tool list", () => {
  it("adds get_document last for an access with a file access; the text tier stays byte for byte", async () => {
    const text = await textLoad();
    const without = await listOf((await testHandler({ text })).handle);
    const withFile = await listOf((await testHandler({ text, file: stubFile({ kind: "busy" }).file })).handle);
    expect(withFile.map((tool) => tool.name)).toEqual([...without.map((tool) => tool.name), "get_document"]);
    expect(JSON.stringify(withFile.slice(0, -1))).toBe(JSON.stringify(without));
    await expect(`${JSON.stringify(withFile.at(-1), null, 1)}\n`).toMatchFileSnapshot("../tools/golden/file-tool.json");
  });

  it("offers nothing to an access with a file access but no text pack: the ids come from search_documents", async () => {
    const names = (await listOf((await testHandler({ file: stubFile({ kind: "busy" }).file })).handle)).map(
      (tool) => tool.name,
    );
    expect(names).not.toContain("get_document");
  });
});

describe("a file in the answer", () => {
  it("as an embedded resource whose blob is the file's base64, beside the text and structuredContent that name it", async () => {
    const file = served(100_000);
    const { file: access, asked } = stubFile(file);
    const { handle } = await testHandler({ text: await textLoad(), file: access });
    const response = await handle(
      request({
        headers: { authorization: "Bearer test", "mcp-protocol-version": "2025-06-18" },
        body: {
          jsonrpc: "2.0",
          id: 7,
          method: "tools/call",
          params: { name: "get_document", arguments: { document: "9001", pages: "2-3" } },
        },
      }),
    );
    expect([response.status, response.body, response.parts?.length]).toEqual([200, "", file.base64.length + 2]);
    const result = (
      JSON.parse(bodyText(response)) as {
        id: number;
        result: { content: Record<string, unknown>[]; structuredContent: Record<string, unknown> };
      }
    ).result;
    expect(asked).toEqual([{ document: "9001", pages: [2, 3] }]);
    expect(result.content[1]).toEqual({
      type: "resource",
      resource: {
        uri: "studium-autopilot://document/9001?pages=2-3",
        mimeType: "application/pdf",
        blob: Buffer.from(file.bytes).toString("base64"),
      },
    });
    expect(result.structuredContent).toEqual({
      as_of: { source: "student's device", sent: expect.any(String) },
      document: "9001",
      title: "Kapitel 3: Optimierung",
      module: "S100",
      path: "S100 Mathematik I/Folien/S100 Kapitel 3.pdf",
      name: "Testfolien 3.pdf",
      type: "application/pdf",
      bytes: 100_000,
      pages: 4,
      range: "2-3",
    });
    expect(JSON.parse(result.content[0]?.text as string)).toEqual(result.structuredContent);
    // The cap's one exemption: the file. What a client shows as text stays under it.
    expect(utf8Length(bodyText(response))).toBeGreaterThan(MAX_RESULT_BYTES);
    expect(utf8Length(result.content[0]?.text as string)).toBeLessThanOrEqual(MAX_RESULT_BYTES);
    expect(bodyText(response)).not.toContain(file.mark);
  });

  it("in the modern era too, and an image as image content", async () => {
    const file = served(2_000, "image/png");
    const { handle } = await testHandler({ text: await textLoad(), file: stubFile(file).file });
    const response = await handle(
      request({
        headers: {
          authorization: "Bearer test",
          "mcp-protocol-version": "2026-07-28",
          "mcp-method": "tools/call",
          "mcp-name": "get_document",
        },
        body: {
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: {
            name: "get_document",
            arguments: { document: "9001" },
            _meta: {
              "io.modelcontextprotocol/protocolVersion": "2026-07-28",
              "io.modelcontextprotocol/clientCapabilities": {},
            },
          },
        },
      }),
    );
    const result = (
      JSON.parse(bodyText(response)) as { result: { resultType: string; content: Record<string, unknown>[] } }
    ).result;
    expect(result.resultType).toBe("complete");
    expect(result.content[1]).toEqual({
      type: "image",
      data: Buffer.from(file.bytes).toString("base64"),
      mimeType: "image/png",
    });
  });

  it("keeps its text under the cap when cleaning lengthens the names: a path whose characters NFKC makes many", async () => {
    const path = `${"\uFDFA".repeat(990)}!ab.cd/x`;
    const text = await textLoad([{ ...(TEXT_SOURCES[0] as (typeof TEXT_SOURCES)[number]), path }]);
    const { handle } = await testHandler({ text, file: stubFile(served(1_000)).file });
    const result = await callTool(handle, "get_document", { document: "9001" });
    expect(utf8Length(result.content[0]?.text as string)).toBeLessThanOrEqual(MAX_RESULT_BYTES);
    expect(String(result.structuredContent?.path).endsWith("…")).toBe(true);
  });

  it("refuses to write an answer whose mark isn't there exactly once", () => {
    const file = { mark: "file-x", uri: "u", mimeType: "application/pdf", base64: [] };
    expect(() => rpcFileResult(1, { content: [] }, file)).toThrow();
    expect(() => rpcFileResult(1, { content: ["file-x", "file-x"] }, file)).toThrow();
    expect(rpcFileResult(1, { content: ["file-x"] }, { ...file, base64: [new Uint8Array([0x41])] }).parts).toEqual([
      '{"jsonrpc":"2.0","id":1,"result":{"content":["',
      new Uint8Array([0x41]),
      '"]}}',
    ]);
  });
});

describe("when the file doesn't come", () => {
  it("a result with the reason and what to do, never the document's ILIAS address (nor any other)", async () => {
    const cases: [FileFetch, string, string][] = [
      [{ kind: "unavailable", reason: "needs_vpn" }, "not_available", "needs_vpn"],
      [{ kind: "unavailable", reason: "device_locked" }, "not_available", "device_locked"],
      [{ kind: "no_answer", device: "phone", woken: true }, "not_available", "pending_tap"],
      [{ kind: "no_answer", device: "phone", woken: false }, "not_available", "device_unreachable"],
      [{ kind: "no_answer", device: "computer", woken: false }, "not_available", "device_unreachable"],
      [{ kind: "unconfirmed" }, "not_available", "unconfirmed"],
      [{ kind: "limited", retryAfter: 600 }, "rate_limited", "limited"],
      [{ kind: "busy" }, "upstream_unavailable", "busy"],
      [{ kind: "unreadable" }, "not_available", "unreadable"],
      [{ kind: "ended" }, "not_available", "ended"],
    ];
    for (const [fetched, code, reason] of cases) {
      const { handle } = await testHandler({ text: await textLoad(), file: stubFile(fetched).file });
      const result = await callTool(handle, "get_document", { document: "9001" });
      const error = errorOf(result) as {
        code: string;
        reason?: string;
        text_available?: boolean;
        message: string;
        hint: string;
      };
      expect([error.code, error.reason, error.text_available], JSON.stringify(fetched)).toEqual([code, reason, true]);
      expect(error.hint, JSON.stringify(fetched)).toContain("read_document");
      expect(error.message.length * error.hint.length, JSON.stringify(fetched)).toBeGreaterThan(0);
      expect(Object.keys(error), JSON.stringify(fetched)).not.toContain("link");
      expect(JSON.stringify(result), JSON.stringify(fetched)).not.toMatch(/goto\.php|ovidius|https?:/);
    }
  });

  it("offers read_document meanwhile only where the text pack holds the document", () => {
    const text = { message: "m", hint: "Call again." };
    expect(withMeanwhile(text, false)).toEqual(text);
    expect(withMeanwhile(text, true).hint).toBe("Call again. Meanwhile read its text with read_document.");
  });

  it("refuses an unknown document and a page past its end without asking the device", async () => {
    const { file, asked } = stubFile({ kind: "busy" });
    const { handle } = await testHandler({ text: await textLoad(), file });
    expect(errorOf(await callTool(handle, "get_document", { document: "4711" })).code).toBe("invalid_argument");
    expect(errorOf(await callTool(handle, "get_document", { document: "9002", pages: "3" })).message).toBe(
      "The document has 2 pages.",
    );
    expect(asked).toEqual([]);
  });
});

describe("readPages", () => {
  it("reads 5, 5-7 and 5–7, nothing for empty, and refuses the rest", () => {
    expect([readPages(""), readPages("5"), readPages(" 5-7 "), readPages("5–7")]).toEqual([
      null,
      [5, 5],
      [5, 7],
      [5, 7],
    ]);
    for (const bad of ["0", "7-5", "1-10000", "fünf", "5,7", "-3"]) expect(readPages(bad), bad).toBe("bad");
  });
});
