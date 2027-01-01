import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, expect, it } from "vitest";
import { SUGGESTION_URL } from "@studium-autopilot/core";
import { createSuggestionPost, type SuggestionFetch } from "./suggestion";

const servers: ReturnType<typeof createServer>[] = [];
afterEach(() => {
  for (const server of servers.splice(0)) server.close();
});

/** A stand-in for the receiver on this PC, reached through Node's own fetch in the receiver's place. */
async function receiver(answer: { status: number; location?: string }) {
  const got: { body: string; headers: Record<string, unknown> }[] = [];
  const asked: string[] = [];
  const server = createServer((request, response) => {
    let body = "";
    request.on("data", (chunk) => (body += String(chunk)));
    request.on("end", () => {
      got.push({ body, headers: request.headers });
      response.writeHead(answer.status, answer.location ? { location: answer.location } : {}).end();
    });
  });
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const local = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
  const here: SuggestionFetch = (url, init) => (asked.push(url), fetch(local, init));
  return { got, asked, post: createSuggestionPost(here) };
}

it("sends the page's words to the phones' receiver alone, without a cookie, and gives its answer", async () => {
  const { got, asked, post } = await receiver({ status: 201 });
  const json = '{"art":"funktion","text":"Dunkler Modus für Karten","app":"1.0.11"}';
  expect(await post(json)).toBe(201);
  expect(asked).toEqual([SUGGESTION_URL]);
  expect(got.map((request) => request.body)).toEqual([json]);
  expect(got[0]?.headers["content-type"]).toBe("application/json");
  expect(got[0]?.headers).not.toHaveProperty("cookie");
});

it("follows no redirect, and says so when nothing arrived", async () => {
  const other = await receiver({ status: 201 });
  const { post } = await receiver({ status: 307, location: "http://127.0.0.1:1/" });
  expect(await post("{}")).toBeNull();
  expect(other.got).toEqual([]);
  expect(await createSuggestionPost(() => Promise.reject(new Error("offline")))("{}")).toBeNull();
});
