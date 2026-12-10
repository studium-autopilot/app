/**
 * The demo's university website: only the file the timeout probe asks for (`UNI_WEB_PROBE_URL`), with invented content in the
 * shape of a robots.txt; every other path is a 404, which still counts as an answer.
 */
import type { DemoReply, DemoServer } from "./http";

const ROBOTS = "User-agent: *\nDisallow: /demo/\n";

export const websiteServer: DemoServer = (request): DemoReply =>
  request.method === "GET" && request.parsed.path === "/robots.txt"
    ? { status: 200, headers: { "content-type": "text/plain; charset=utf-8" }, body: ROBOTS }
    : { status: 404, headers: { "content-type": "text/plain; charset=utf-8" }, body: "" };
