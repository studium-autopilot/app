/**
 * A world's MCP handler on a local port, for a real MCP client (Claude Code): every request goes to the connector's own handler,
 * and each `tools/call` is recorded with the answer the client got, so grading reads what the connector saw, not what the client
 * says it did. One server per sample, so a sample's deck or plan change never reaches another.
 */
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import type { RecordedCall } from "./grade";
import type { Handle } from "./world";

export interface Served {
  url: string;
  calls: RecordedCall[];
  close(): Promise<void>;
}

async function bodyOf(request: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString("utf8");
}

interface Rpc {
  method?: string;
  params?: { name?: string; arguments?: unknown };
}

interface RpcAnswer {
  result?: { isError?: boolean; content?: { text?: string }[] };
  error?: { message?: string };
}

function record(calls: RecordedCall[], body: string, answer: string) {
  let rpc: Rpc;
  try {
    rpc = JSON.parse(body) as Rpc;
  } catch {
    return;
  }
  if (rpc.method !== "tools/call") return;
  let parsed: RpcAnswer = {};
  try {
    parsed = JSON.parse(answer) as RpcAnswer;
  } catch {
    // An answer that isn't JSON is recorded as an error with its text.
  }
  const text = parsed.result?.content?.map((part) => part.text ?? "").join("\n") ?? parsed.error?.message ?? answer;
  calls.push({ tool: String(rpc.params?.name ?? ""), args: rpc.params?.arguments ?? {}, isError: parsed.result?.isError === true || parsed.error !== undefined, text });
}

export async function serve(handle: Handle): Promise<Served> {
  const calls: RecordedCall[] = [];
  const server = createServer((request, response) => {
    void (async () => {
      const body = request.method === "GET" || request.method === "HEAD" ? "" : await bodyOf(request);
      const answer = await handle({
        method: request.method ?? "GET",
        url: `http://127.0.0.1${request.url ?? "/"}`,
        header: (name) => {
          const value = request.headers[name.toLowerCase()];
          return Array.isArray(value) ? value.join(", ") : (value ?? null);
        },
        body,
      });
      if (answer.status === 200) record(calls, body, answer.body);
      response.writeHead(answer.status, answer.headers);
      response.end(answer.status === 202 ? undefined : answer.body);
    })().catch((error: unknown) => {
      response.writeHead(500);
      response.end(String(error));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return { url: `http://127.0.0.1:${port}/mcp`, calls, close: () => new Promise((resolve) => server.close(() => resolve())) };
}
