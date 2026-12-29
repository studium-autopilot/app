/**
 * The fake's live channel: the hub's own rules (`server/live.ts`) over sockets in memory. A device's end hears what the hub says a
 * microtask later, as over a network, and a test can cut the line (`drop`), which tells neither end why.
 */
import { LIVE_PING, LIVE_PONG } from "../../live";
import { liveHub, type LiveHub, type LiveSocket, type RelayLive } from "../../server/live";

/** The device's end of a socket. */
export interface FakeLiveEnd {
  onmessage: ((text: string) => void) | null;
  onclose: ((code: number) => void) | null;
  send(text: string): void;
  close(): void;
}

export interface FakeLive extends RelayLive {
  /** The slots open in `space` now. */
  open(space: string): string[];
  /** The line of every open socket breaks. */
  drop(): void;
}

export function fakeLive(): FakeLive {
  const spaces = new Map<string, { hub: LiveHub; sockets: Set<LiveSocket & { end: FakeLiveEnd }> }>();
  const of = (id: string) => {
    let space = spaces.get(id);
    if (!space) {
      const sockets = new Set<LiveSocket & { end: FakeLiveEnd }>();
      spaces.set(id, (space = { sockets, hub: liveHub(() => [...sockets]) }));
    }
    return space;
  };
  return {
    async connect(id, slot, seq) {
      const { hub, sockets } = of(id);
      const gone = (code: number) => {
        if (!sockets.delete(socket)) return;
        queueMicrotask(() => end.onclose?.(code));
        hub.left();
      };
      // One queue, so what came before the device listens waits for it, as a platform's socket keeps it, and stays the first.
      const waiting: string[] = [];
      let listener: FakeLiveEnd["onmessage"] = null;
      const flush = () => {
        while (listener && waiting.length > 0) listener(waiting.shift()!);
      };
      const deliver = (text: string) => {
        waiting.push(text);
        queueMicrotask(flush);
      };
      const end: FakeLiveEnd = {
        get onmessage() {
          return listener;
        },
        set onmessage(next) {
          listener = next;
          queueMicrotask(flush);
        },
        onclose: null,
        send: (text) => {
          if (text === LIVE_PING && sockets.has(socket)) deliver(LIVE_PONG);
        },
        close: () => gone(1000),
      };
      const socket = {
        slot,
        end,
        send: deliver,
        close: (code: number) => gone(code),
      };
      hub.replaced(slot);
      sockets.add(socket);
      hub.joined(socket, seq);
      return end;
    },
    changed: async (id, slot, seq) => of(id).hub.changed(slot, seq),
    removed: async (id, slot) => of(id).hub.removed(slot),
    open: (id) => [...of(id).sockets].map((one) => one.slot).sort(),
    drop: () => {
      for (const { sockets } of spaces.values()) for (const one of [...sockets]) one.close(1006, "");
    },
  };
}
