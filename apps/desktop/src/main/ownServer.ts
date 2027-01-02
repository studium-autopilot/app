/**
 * The copy on the student's own server (docs/desktop.md): the phones' `mirrorHttp` (HTTPS only, the app's own paths below
 * `studium-autopilot/`, no cookies, no redirect followed, an answer from another address counts as none) over Node's fetch. The
 * documents go there, so the page can't choose the place: a new address counts only after the student agreed in a window of this
 * process, and the stored password is put in here. Nothing logs or keeps a header or a body.
 */
import type { DesktopMirror, DesktopMirrorRequest } from "@studium-autopilot/bridge";
import { MIRROR_FOLDER, basicAuthorization, mirrorHttp, parseMirrorAddress } from "@studium-autopilot/bridge/mirror";
import { bodyWithin } from "@studium-autopilot/bridge/relay";
import { MIRROR_MAX_BYTES } from "@studium-autopilot/uni";
import type { NodeFetch } from "./relay/http";
import { MIRROR_ADDRESSES_KEY, MIRROR_PASSWORD_KEY, type Vault } from "./store/secrets";

/** What the window of `ask` says: the host first, which decides who gets the documents. */
export const ownServerQuestion = (address: string) => ({
  type: "question" as const,
  message: `Deine Unterlagen auf ${new URL(address).host} kopieren?`,
  detail:
    `${address}\n\nDie App meldet sich dort mit dem Benutzernamen und Passwort an, die du eingegeben hast. Ist das Kopieren eingeschaltet, ` +
    "gehen deine Unterlagen dorthin. Bestätige nur einen Server, der dir gehört.",
  buttons: ["Abbrechen", "Bestätigen"],
  defaultId: 0,
  cancelId: 0,
  noLink: true,
});

export interface OwnServer {
  confirm: DesktopMirror["confirm"];
  send(request: DesktopMirrorRequest, signal: AbortSignal): ReturnType<DesktopMirror["send"]>;
}

/** `https://host/path/studium-autopilot/blobs/…` in the student's address and the app's path; the last such folder counts. */
function split(url: string): { address: string; path: string } | null {
  const at = url.lastIndexOf(`/${MIRROR_FOLDER}`) + 1;
  return at > 0 ? { address: url.slice(0, at), path: url.slice(at + MIRROR_FOLDER.length) } : null;
}

export function createOwnServer(deps: {
  fetch: NodeFetch;
  vault: Vault;
  /** What the page has in place of the stored password. */
  placeholder: string;
  /** The window that asks whether the documents may go to `address`. */
  ask(address: string): Promise<boolean>;
}): OwnServer {
  const confirmed = async (): Promise<string[]> => {
    const saved: unknown = JSON.parse((await deps.vault.get(MIRROR_ADDRESSES_KEY)) ?? "[]");
    return Array.isArray(saved) ? saved.filter((one) => typeof one === "string") : [];
  };
  // One window at a time; a second question meanwhile is a no, never a click that lands on another address than the one read.
  let asking = false;

  const authorizationOf = async (header: string): Promise<string | null> => {
    const [user = "", ...rest] = Buffer.from(header.replace(/^Basic /, ""), "base64")
      .toString("utf8")
      .split(":");
    if (rest.join(":") !== deps.placeholder) return header;
    const password = await deps.vault.get(MIRROR_PASSWORD_KEY);
    return password === null ? null : basicAuthorization(user, password);
  };

  return {
    async confirm(typed) {
      const address = parseMirrorAddress(typed);
      if (address === null || asking) return false;
      asking = true;
      try {
        if ((await confirmed()).includes(address)) return true;
        if (!(await deps.ask(address))) return false;
        await deps.vault.set(MIRROR_ADDRESSES_KEY, JSON.stringify([...(await confirmed()), address]));
        return true;
      } finally {
        asking = false;
      }
    },
    async send({ method, url, headers, body }, signal) {
      const place = split(url);
      const { authorization, "content-type": contentType } = headers;
      if (!place || authorization === undefined || !(await confirmed()).includes(place.address)) return null;
      const http = mirrorHttp(
        place.address,
        () => authorizationOf(authorization),
        async (to, { body: bytes, headers: sent, ...init }) => {
          const response = await deps.fetch(to, {
            ...init,
            headers: { ...sent },
            ...(bytes !== undefined ? { body: bytes as NonNullable<BodyInit> } : {}),
          });
          return {
            status: response.status,
            url: response.url,
            headers: response.headers,
            body: response.body,
            text: async () => {
              const read = await bodyWithin(response, MIRROR_MAX_BYTES);
              if (read === null) throw new Error("answer too large");
              return new TextDecoder().decode(read);
            },
          };
        },
      );
      return http({
        method,
        path: place.path,
        signal,
        ...(body !== undefined ? { body } : {}),
        ...(contentType !== undefined ? { contentType } : {}),
      });
    },
  };
}
