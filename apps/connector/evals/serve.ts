/** Serves a world's MCP handler on a local port and records tool calls. */
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import { bodyText } from "../../../packages/connector/src/testing";
import type { RecordedCall } from "./grade";
import type { Handle } from "./world";

async function bodyOf(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString("utf8");
}

function record(calls: RecordedCall[], body: string, answer: string) {
  let rpc: { method?: string; params?: { name?: string; arguments?: unknown } };
  try {
    rpc = JSON.parse(body) as typeof rpc;
  } catch {
    return;
  }
  if (rpc.method !== "tools/call") return;
  let parsed: { result?: { isError?: boolean; content?: { text?: string }[] }; error?: { message?: string } } = {};
  try {
    parsed = JSON.parse(answer) as typeof parsed;
  } catch {
    // Non-JSON recorded as error below.
  }
  const text = parsed.result?.content?.map((part) => part.text ?? "").join("\n") ?? parsed.error?.message ?? answer;
  calls.push({
    tool: String(rpc.params?.name ?? ""),
    args: rpc.params?.arguments ?? {},
    isError: parsed.result?.isError === true || parsed.error !== undefined,
    text,
  });
}

export async function serve(handle: Handle): Promise<{ url: string; calls: RecordedCall[]; close(): Promise<void> }> {
  const calls: RecordedCall[] = [];
  const server = createServer((req, res) => {
    void (async () => {
      const body = req.method === "GET" || req.method === "HEAD" ? "" : await bodyOf(req);
      const answer = await handle({
        method: req.method ?? "GET",
        url: `http://127.0.0.1${req.url ?? "/"}`,
        header: (name) => {
          const v = req.headers[name.toLowerCase()];
          return Array.isArray(v) ? v.join(", ") : (v ?? null);
        },
        body,
      });
      const text = bodyText(answer);
      if (answer.status === 200) record(calls, body, text);
      res.writeHead(answer.status, answer.headers);
      res.end(answer.status === 202 ? undefined : text);
    })().catch((e: unknown) => {
      res.writeHead(500);
      res.end(String(e));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}/mcp`,
    calls,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}
