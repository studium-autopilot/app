/**
 * What every sign-in page shares (`pages.ts`, `approvalPages.ts`): the frame, the style, the name a page gives the client, and
 * the strict headers. Plain HTML in German (du), with one script allowed by its hash that no page needs (`pageScript.ts`). Colours are the app's (docs/design.md › Colours), the client's
 * host in the app's serif where installed. Nothing loads, nothing frames a page, and a form may send only to this server and on
 * to the client's own redirect.
 */
import type { ClientInfo, HttpResponse } from "@studium-autopilot/connector";
import { PAGE_SCRIPT, PAGE_SCRIPT_HASH } from "./pageScript";

export const esc = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char,
  );

const STYLE = `
:root{--bg:#f4f7fb;--card:#fff;--text:#172137;--muted:#4d586c;--border:#dbe0e9;--accent:#1b56ca;--accent-text:#1b56ca;--warn:#9c5902;--bad:#b71920;color-scheme:light dark}
@media (prefers-color-scheme:dark){:root{--bg:#0d1118;--card:#1d212b;--text:#eceef4;--muted:#b0b8c6;--border:#363b45;--accent:#2a66dc;--accent-text:#95bbff;--warn:#f8bb5e;--bad:#f06b68}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--text);font:17px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif;-webkit-text-size-adjust:100%}
main{max-width:30rem;margin:0 auto;padding:max(2rem,6vh) 1rem 3rem}
.app{margin:0 0 2rem;color:var(--muted);font-size:15px;font-weight:600}
h1{margin:0;font:500 1.15rem/1.3 Vollkorn,"Iowan Old Style",Charter,Georgia,serif;color:var(--muted)}
.host{margin:.15rem 0 1rem;font:500 clamp(2rem,9vw,2.6rem)/1.15 Vollkorn,"Iowan Old Style",Charter,Georgia,serif;overflow-wrap:anywhere}
.by{margin:-.6rem 0 1rem;color:var(--muted);font-size:15px}
p{margin:0 0 1rem}
.note{border-left:4px solid var(--warn);padding:.15rem 0 .15rem .85rem;margin:1.5rem 0}
.error{color:var(--bad);font-weight:600}
details{margin:0 0 1rem}
summary{cursor:pointer;color:var(--accent-text);font-weight:600;font-size:15px;padding:.25rem 0}
details p{margin:.5rem 0 0;color:var(--muted);font-size:15px}
form{margin-top:1.75rem}
label{display:block;font-size:15px;font-weight:600;margin-bottom:.4rem}
input{width:100%;font:600 1.5rem/1.2 ui-rounded,-apple-system,system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase;padding:.7rem .8rem;border:1px solid var(--border);border-radius:12px;background:var(--card);color:var(--text)}
input:focus,button:focus-visible,a:focus-visible{outline:3px solid var(--accent-text);outline-offset:2px}
button,.button{margin-top:1rem;width:100%;min-height:50px;font:600 17px/1 -apple-system,system-ui,sans-serif;border:0;border-radius:12px;background:var(--accent);color:#fff}
.button{display:flex;align-items:center;justify-content:center;text-decoration:none}
.secondary{background:transparent;color:var(--accent-text);box-shadow:inset 0 0 0 1.5px var(--border)}
.plain{width:auto;min-height:44px;margin-top:.75rem;padding:0;background:none;color:var(--accent-text);font-size:15px}
.hint{margin:.6rem 0 0;color:var(--muted);font-size:15px}
.qr{display:block;width:min(100%,15rem);height:auto;margin:.25rem 0 1.25rem;border-radius:14px;box-shadow:0 0 0 1px var(--border)}
.computer{display:none}
@media (hover:hover) and (pointer:fine){.phone{display:none}.computer{display:block}}
.waiting{display:flex;align-items:center;gap:.6rem;margin:1.5rem 0 0;color:var(--muted);font-size:15px}
.waiting::before{content:"";flex:none;width:.55rem;height:.55rem;border-radius:50%;background:var(--accent-text);animation:waiting 1.8s ease-in-out infinite}
@keyframes waiting{50%{opacity:.2}}
@media (prefers-reduced-motion:reduce){.waiting::before{animation:none}}
.small{margin-top:2.5rem;color:var(--muted);font-size:13px}
`;

const LOOPBACK = /^(127\.|\[::1\]|localhost$)/;

/**
 * The student's name for the client: a known client's web host, "a program on your computer" with its publisher, or a program
 * nobody vouches for (it registered itself), by its redirect's host.
 */
export function clientName(client: Pick<ClientInfo, "kind" | "host">): { name: string; by?: string } {
  if (client.kind === "local") return { name: "ein Programm auf deinem Rechner", by: `Herausgeber: ${client.host}` };
  if (client.kind === "registered")
    return {
      name: LOOPBACK.test(client.host)
        ? "unbekanntes Programm auf deinem Rechner"
        : `unbekanntes Programm: ${client.host}`,
    };
  return { name: client.host };
}

/** "Verbinden mit", the client in large type and the lines under it: the first thing every sign-in page says. */
export function asking(client: Pick<ClientInfo, "kind" | "host">, redirectHost?: string): string {
  const { name, by } = clientName(client);
  return (
    `<h1>Verbinden mit</h1><p class="host">${esc(name)}</p>${by ? `<p class="by">${esc(by)}</p>` : ""}` +
    (redirectHost ? `<p class="by">Der Zugang geht an: ${esc(redirectHost)}</p>` : "")
  );
}

/** The footer: whose page this is. */
export const ownPage = (client: Pick<ClientInfo, "kind" | "host">) =>
  `<p class="small">Diese Seite gehört zu Studium Autopilot, nicht zu ${client.kind === "web" ? esc(clientName(client).name) : "diesem Programm"}.</p>`;

/** The page; `head` adds to its head (the wait page's reload for a browser without script). */
export function html(title: string, body: string, head = ""): string {
  return (
    `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<meta name="referrer" content="no-referrer"><meta name="robots" content="noindex">${head}<title>${esc(title)}</title><style>${STYLE}</style></head>` +
    `<body><main><p class="app">Studium Autopilot</p>${body}</main><script>${PAGE_SCRIPT}</script></body></html>`
  );
}

export function respond(status: number, body: string, formAction = ""): HttpResponse {
  const form = formAction ? ` ${formAction}` : "";
  return {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      "x-frame-options": "DENY",
      "referrer-policy": "no-referrer",
      "content-security-policy": `default-src 'none'; script-src '${PAGE_SCRIPT_HASH}'; style-src 'unsafe-inline'; form-action 'self'${form}; frame-ancestors 'none'; base-uri 'none'`,
    },
    body,
  };
}
