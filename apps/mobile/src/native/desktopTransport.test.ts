import { describe, expect, it } from "vitest";
import { UniError } from "@studium-autopilot/uni";
import type { DesktopUni, Wired } from "./desktopBridge";
import { fileUri } from "./desktopFiles";
import { desktopTransport } from "./desktopTransport";

const REQUEST = {
  url: "https://ovidius.uni-tuebingen.de/ilias.php",
  method: "GET" as const,
  headers: {},
  body: null,
  redirect: "follow" as const,
  timeoutMs: 1000,
  maxBytes: 1000,
};

function fakeUni(answer: (id: number) => Promise<Wired<never>> | Wired<unknown>) {
  const aborted: number[] = [];
  const sent: unknown[] = [];
  const listeners: ((id: number) => void)[] = [];
  const uni: DesktopUni = {
    text: async (id, request) => (sent.push(request), answer(id) as Wired<never>),
    download: async (id, request) => (sent.push(request), answer(id) as Wired<never>),
    abort: async (id) => void aborted.push(id),
    clearCookies: async () => undefined,
    onAnswered: (listener) => {
      listeners.push(listener);
      return () => undefined;
    },
  };
  return { uni, aborted, sent, answered: (id: number) => listeners.forEach((listener) => listener(id)), listeners };
}

describe("the Windows app's transport over the bridge", () => {
  it("throws the main process's refusal as the UniError the session expects", async () => {
    const { uni } = fakeUni(() => ({ ok: false, error: { kind: "blocked-host", host: "boese.example.org", status: null } }));
    const error = await desktopTransport(uni).text({ ...REQUEST, signal: null }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(UniError);
    expect([(error as UniError).kind, (error as UniError).host, (error as UniError).status]).toEqual(["blocked-host", "boese.example.org", null]);
  });

  it("sends the request without its signal, and turns the caller's abort into an abort of that request", async () => {
    let release: (value: Wired<unknown>) => void = () => undefined;
    const { uni, aborted, sent } = fakeUni(() => new Promise((resolve) => (release = resolve as typeof release)));
    const controller = new AbortController();
    const pending = desktopTransport(uni).text({ ...REQUEST, signal: controller.signal });
    await Promise.resolve();
    controller.abort();
    release({ ok: false, error: { kind: "aborted", host: "ovidius.uni-tuebingen.de", status: null } });
    await expect(pending).rejects.toMatchObject({ kind: "aborted" });
    expect(aborted).toHaveLength(1);
    expect(sent).toEqual([REQUEST]);
  });

  it("keeps onAnswer on this side, and calls it when the main process says the answer to that request arrives (F4)", async () => {
    let release: (value: Wired<unknown>) => void = () => undefined;
    const ids: number[] = [];
    const { uni, sent, answered, listeners } = fakeUni((id) => (ids.push(id), new Promise((resolve) => (release = resolve as typeof release))));
    const heard: string[] = [];
    const transport = desktopTransport(uni);
    const pending = transport.download({ ...REQUEST, destination: "tmp/video", signal: null, onAnswer: (url) => void heard.push(url) });
    await Promise.resolve();
    // What crosses can be cloned: no function goes over IPC.
    expect(sent).toEqual([{ ...REQUEST, destination: "tmp/video" }]);
    expect(() => structuredClone(sent)).not.toThrow();
    answered((ids[0] ?? 0) + 1000);
    expect(heard).toEqual([]);
    answered(ids[0] ?? 0);
    expect(heard).toEqual([REQUEST.url]);
    release({ ok: true, value: { status: 200, url: REQUEST.url, headers: {}, bytes: 1, sha256: null } });
    await pending;
    answered(ids[0] ?? 0);
    expect(heard).toEqual([REQUEST.url]);
    // One listener for the bridge, however many requests.
    const second = transport.text({ ...REQUEST, signal: null, onAnswer: () => undefined }).catch(() => undefined);
    await Promise.resolve();
    release({ ok: false, error: { kind: "network", host: "ovidius.uni-tuebingen.de", status: null } });
    await second;
    expect(listeners).toHaveLength(1);
  });

  it("names files of the student's folder by file URIs Explorer opens", () => {
    expect(fileUri("C:\\Users\\x\\Documents\\Studium Autopilot", ["S100 Mathe", "S100 Folien #3.pdf"])).toBe(
      "file:///C:/Users/x/Documents/Studium%20Autopilot/S100%20Mathe/S100%20Folien%20%233.pdf",
    );
  });
});
