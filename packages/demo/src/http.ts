/** What the demo servers see of a request and what they answer; the transport (`transport.ts`) does cookies and redirects. */
import { parseUrl, queryParam, type ParsedUrl } from "@studium-autopilot/uni";

/** The user name that switches the app to the demo; any non-empty password is accepted. */
export const DEMO_USERNAME = "demo";

export interface DemoRequest {
  method: "GET" | "POST";
  url: string;
  parsed: ParsedUrl;
  /** Decoded form fields of a POST body. */
  form: ReadonlyMap<string, string>;
  /** Cookies the transport holds for this host. */
  cookies: ReadonlyMap<string, string>;
}

export interface DemoReply {
  status: number;
  /** Lower-case names. */
  headers: Record<string, string>;
  body: string | Uint8Array;
  /** Cookies to store for the responding host. */
  setCookies?: Readonly<Record<string, string>>;
}

export type DemoServer = (request: DemoRequest) => DemoReply;

export function query(request: DemoRequest, name: string): string | null {
  return queryParam(request.url, name);
}

export function decodeForm(body: string | null): Map<string, string> {
  const fields = new Map<string, string>();
  for (const pair of (body ?? "").split("&").filter(Boolean)) {
    const eq = pair.indexOf("=");
    const decode = (text: string) => {
      try {
        return decodeURIComponent(text.replace(/\+/g, " "));
      } catch {
        return text;
      }
    };
    fields.set(decode(eq < 0 ? pair : pair.slice(0, eq)), decode(eq < 0 ? "" : pair.slice(eq + 1)));
  }
  return fields;
}

export function demoRequest(
  method: "GET" | "POST",
  url: string,
  body: string | null,
  cookies: ReadonlyMap<string, string>,
): DemoRequest {
  const parsed = parseUrl(url) ?? { scheme: "", authority: "", host: "", port: "", path: "", query: "", fragment: "" };
  return { method, url, parsed, form: decodeForm(body), cookies };
}

export const html = (body: string, status = 200, setCookies?: Record<string, string>): DemoReply => ({
  status,
  headers: { "content-type": "text/html; charset=utf-8" },
  body,
  ...(setCookies ? { setCookies } : {}),
});

export const redirect = (location: string, setCookies?: Record<string, string>, status = 302): DemoReply => ({
  status,
  headers: { location },
  body: "",
  ...(setCookies ? { setCookies } : {}),
});

export const notFound = (): DemoReply => ({
  status: 404,
  headers: { "content-type": "text/html; charset=utf-8" },
  body: "<html><body>Not Found</body></html>",
});

export const calendarReply = (text: string): DemoReply => ({
  status: 200,
  headers: { "content-type": "text/calendar; charset=utf-8" },
  body: text,
});

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  pdf: "application/pdf",
  zip: "application/zip",
};

export function fileReply(name: string, extension: string, bytes: Uint8Array): DemoReply {
  return {
    status: 200,
    headers: {
      "content-type": CONTENT_TYPES[extension] ?? "application/octet-stream",
      "content-length": String(bytes.length),
      "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(`${name}.${extension}`)}`,
    },
    body: bytes,
  };
}
