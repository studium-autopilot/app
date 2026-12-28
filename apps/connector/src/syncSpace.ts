/**
 * The hub of one sync space as a Durable Object: it holds the open sockets of the student's devices, by the rules of
 * `@studium-autopilot/relay/server` (`liveHub`). It stores nothing, not even for a moment: what it knows of a socket is its device's
 * slot, kept with the socket (its attachment), so Cloudflare may put it to sleep between two messages, when it costs nothing, and
 * it knows its devices again when it wakes. A device's sign of life is answered without waking it.
 *
 * Only the relay's route reaches it (`relayLive`), after it checked the device's credential: the paths below are not on the internet.
 */
import {
  LIVE_PING,
  LIVE_PONG,
  LIVE_REPLACED,
  liveHub,
  type LiveHub,
  type LiveSocket,
  type RelayLive,
} from "@studium-autopilot/relay/server";

/** What of workerd's WebSocket and object state this uses. */
interface Socket {
  send(text: string): void;
  close(code?: number, reason?: string): void;
  serializeAttachment(value: unknown): void;
  deserializeAttachment(): unknown;
  readonly readyState: number;
}
interface State {
  acceptWebSocket(socket: Socket): void;
  getWebSockets(): Socket[];
  setWebSocketAutoResponse(pair: unknown): void;
}
declare const WebSocketPair: new () => { 0: Socket; 1: Socket };
declare const WebSocketRequestResponsePair: new (request: string, response: string) => unknown;

const OPEN = 1;

export class SyncSpace {
  private readonly hub: LiveHub;

  constructor(private readonly state: State) {
    state.setWebSocketAutoResponse(new WebSocketRequestResponsePair(LIVE_PING, LIVE_PONG));
    this.hub = liveHub(() => this.open());
  }

  private socketOf(socket: Socket): LiveSocket {
    return {
      slot: String(socket.deserializeAttachment()),
      send: (text) => socket.send(text),
      close: (code, reason) => socket.close(code, reason),
    };
  }

  private open(): LiveSocket[] {
    return this.state.getWebSockets().flatMap((one) => (one.readyState === OPEN ? [this.socketOf(one)] : []));
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const slot = url.searchParams.get("slot");
    const seq = Number(url.searchParams.get("seq") ?? 0);
    switch (url.pathname) {
      case "/connect": {
        const { 0: device, 1: own } = new WebSocketPair();
        // Before it is accepted, so it is never among the open ones without its slot; the older ones of its device go first.
        own.serializeAttachment(slot ?? "");
        this.replace(slot ?? "");
        this.state.acceptWebSocket(own);
        this.hub.joined(this.socketOf(own), seq);
        return new Response(null, { status: 101, webSocket: device } as ResponseInit);
      }
      case "/changed":
        this.hub.changed(slot ?? "", seq);
        return new Response(null, { status: 204 });
      case "/removed":
        this.hub.removed(slot);
        return new Response(null, { status: 204 });
      default:
        return new Response(null, { status: 404 });
    }
  }

  /** The device's older sockets: `joined` can't tell the new one from them, since each reading of the sockets makes new values. */
  private replace(slot: string): void {
    for (const one of this.open()) if (one.slot === slot) one.close(LIVE_REPLACED, "replaced");
  }

  /** A device sends nothing but its sign of life, which never gets here. */
  webSocketMessage(socket: Socket): void {
    socket.close(1008, "unexpected");
  }

  webSocketClose(socket: Socket): void {
    try {
      socket.close(1000);
    } catch {
      // Closed on both sides already.
    }
    this.hub.left();
  }

  webSocketError(): void {
    this.hub.left();
  }
}

/** What of a Durable Object namespace the relay uses. */
export interface SpaceHubs {
  idFromName(name: string): unknown;
  get(id: unknown): { fetch(input: string, init?: RequestInit): Promise<Response> };
  jurisdiction?(name: "eu"): SpaceHubs;
}

/** The relay's live channel over the spaces' hubs, each in the EU as the relay's database and bucket are. */
export function relayLive(hubs: SpaceHubs, inEu: boolean): RelayLive {
  const namespace = inEu && hubs.jurisdiction ? hubs.jurisdiction("eu") : hubs;
  const ask = (space: string, path: string, query: Record<string, string>, init?: RequestInit) =>
    namespace.get(namespace.idFromName(space)).fetch(`https://space/${path}?${new URLSearchParams(query)}`, init);
  return {
    connect: (space, slot, seq) =>
      ask(space, "connect", { slot, seq: String(seq) }, { headers: { upgrade: "websocket" } }),
    changed: async (space, slot, seq) => void (await ask(space, "changed", { slot, seq: String(seq) })),
    removed: async (space, slot) => void (await ask(space, "removed", slot === null ? {} : { slot })),
  };
}
