/**
 * The hub of one sync space as a Durable Object: it holds the open sockets of the student's devices, by the rules of
 * `@studium-autopilot/relay/server` (`liveHub`). It stores nothing, not even for a moment: what it knows of a socket is its device's
 * slot, kept with the socket (its attachment), so Cloudflare may put it to sleep between two messages, when it costs nothing, and
 * it knows its devices again when it wakes. A device's sign of life is answered without waking it.
 *
 * Only the relay's route reaches it (`relayLive`), after it checked the device's credential: the paths below are not on the internet.
 */
import {
  LIVE_GONE_MS,
  LIVE_PING,
  LIVE_PONG,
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
  /** When the platform last answered the socket's sign of life; null: never yet. */
  getWebSocketAutoResponseTimestamp(socket: Socket): Date | null;
}
declare const WebSocketPair: new () => { 0: Socket; 1: Socket };
declare const WebSocketRequestResponsePair: new (request: string, response: string) => unknown;

const OPEN = 1;

/** What a socket carries through the object's sleep: its device's slot, and when it opened. */
interface Attached {
  slot: string;
  at: number;
}
const attachedTo = (socket: Socket) => socket.deserializeAttachment() as Attached;

export class SyncSpace {
  private readonly hub: LiveHub;

  constructor(private readonly state: State) {
    state.setWebSocketAutoResponse(new WebSocketRequestResponsePair(LIVE_PING, LIVE_PONG));
    this.hub = liveHub(() => this.open());
  }

  private socketOf(socket: Socket): LiveSocket {
    return {
      slot: attachedTo(socket).slot,
      send: (text) => socket.send(text),
      close: (code, reason) => socket.close(code, reason),
    };
  }

  private open(): LiveSocket[] {
    return this.state.getWebSockets().flatMap((one) => (one.readyState === OPEN ? [this.socketOf(one)] : []));
  }

  /** Closes the sockets of devices that are gone without a word (`LIVE_GONE_MS`); whether there were any. */
  private sweep(now: number): boolean {
    const gone = this.state.getWebSockets().filter((one) => {
      const answered = this.state.getWebSocketAutoResponseTimestamp(one)?.getTime() ?? 0;
      return one.readyState === OPEN && now - Math.max(attachedTo(one).at, answered) > LIVE_GONE_MS;
    });
    for (const one of gone) one.close(1001, "gone");
    return gone.length > 0;
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const slot = url.searchParams.get("slot");
    const seq = Number(url.searchParams.get("seq") ?? 0);
    switch (url.pathname) {
      case "/connect": {
        const { 0: device, 1: own } = new WebSocketPair();
        // Before it is accepted, so it is never among the open ones without its slot; the older ones of its device go first.
        own.serializeAttachment({ slot: slot ?? "", at: Date.now() } satisfies Attached);
        this.sweep(Date.now());
        this.hub.replaced(slot ?? "");
        this.state.acceptWebSocket(own);
        this.hub.joined(this.socketOf(own), seq);
        return new Response(null, { status: 101, webSocket: device } as ResponseInit);
      }
      case "/changed":
        if (this.sweep(Date.now())) this.hub.left();
        this.hub.changed(slot ?? "", seq);
        return new Response(null, { status: 204 });
      case "/removed":
        this.hub.removed(slot);
        // At once: the close's own event can take long, and until then the others would hurry their uploads for nobody.
        this.hub.left();
        return new Response(null, { status: 204 });
      default:
        return new Response(null, { status: 404 });
    }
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

/** A hub that hasn't answered within this counts as failed: the janitor's next deletion and the sweep wait behind it. */
export const HUB_MS = 2_000;

/** An answer the hub didn't mean: Cloudflare's own error, once the day's free Durable Objects are used up, comes as one too. */
async function refused(answer: Response): Promise<never> {
  await answer.body?.cancel();
  throw new Error(`the space's hub answered ${answer.status}`);
}

/** Rings the hub: rejects without its 204 in time. */
async function inTime(answer: Promise<Response>): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, fail) => {
    timer = setTimeout(() => fail(new Error("the space's hub didn't answer")), HUB_MS);
  });
  // One that fails after the time is up was given up on already.
  answer.catch(() => undefined);
  try {
    const rung = await Promise.race([answer, late]);
    if (rung.status !== 204) await refused(rung);
  } finally {
    clearTimeout(timer);
  }
}

/** The relay's live channel over the spaces' hubs, each in the EU as the relay's database and bucket are. */
export function relayLive(hubs: SpaceHubs, inEu: boolean): RelayLive {
  const ask = async (space: string, path: string, query: Record<string, string>, init?: RequestInit) => {
    const namespace = inEu ? hubs.jurisdiction?.("eu") : hubs;
    if (!namespace) throw new Error("the hubs can't be kept in the EU");
    return namespace
      .get(namespace.idFromName(space))
      .fetch(`https://space/${path}?${new URLSearchParams(query)}`, init);
  };
  return {
    async connect(space, slot, seq) {
      const answer = await ask(space, "connect", { slot, seq: String(seq) }, { headers: { upgrade: "websocket" } });
      return answer.status === 101 ? answer : refused(answer);
    },
    changed: (space, slot, seq) => inTime(ask(space, "changed", { slot, seq: String(seq) })),
    removed: (space, slot) => inTime(ask(space, "removed", slot === null ? {} : { slot })),
  };
}
