/**
 * Test support, imported only by tests: the matrix's common run. The first device starts (a first start, a to-do, a deck), the
 * others come in order: the first one with the relay makes the space (`Fleet.start`: its own gate, or the stand-in), the later
 * ones join by a code it shows, and each syncs at once, as the welcome waits for its first sync. Then every device edits, rates
 * and takes a rating back, one deletes the first start's to-do, and they sync until nothing changes. What each holds and what the
 * backends hold is kept, so a case's assertions run after its fleet closed.
 */
import { converge, deleteTodo, edit, FIRST_TODO, firstStart, listDocuments, type Converged, type Edited, type Held } from "./converge";
import { KINDS, type Device, type DeviceKind, type Fleet, type Started } from "./fleet";

export interface Played {
  /** The device that made the relay space and how; null: none has the relay. */
  maker: { kind: DeviceKind; name: string; started: Started } | null;
  end: Converged;
  edited: Map<string, Edited>;
  devices: { name: string; kind: DeviceKind; id: string }[];
}

/**
 * Devices in `kinds`' order join the student's sync: the first starts, the first with the relay makes the space, the later ones
 * join by its code; then they sync until nothing changes. Returns the device that made the relay space.
 */
export async function gather(f: Fleet, kinds: readonly DeviceKind[]): Promise<{ device: Device; started: Started } | null> {
  let maker: { device: Device; started: Started } | null = null;
  for (const [at, kind] of kinds.entries()) {
    const device = await f.add(kind);
    // Each device lists the student's documents itself (its own ILIAS refresh): an acknowledgment travels only for listed ones.
    await listDocuments(device);
    if (at === 0) await firstStart(device);
    if (KINDS[kind].relay) {
      if (maker) await f.join(device, maker.device);
      else maker = { device, started: await f.start(device) };
    }
    await device.sync();
  }
  await converge(f);
  return maker;
}

/** `gather`, then every device (or those `editors` picks) edits, the last one deletes the first start's to-do, and they converge. */
export async function play(f: Fleet, kinds: readonly DeviceKind[], editors?: (device: Device, at: number) => boolean): Promise<Played> {
  const maker = await gather(f, kinds);
  const edited = new Map<string, Edited>();
  for (const [index, device] of f.devices.entries()) if (!editors || editors(device, index)) edited.set(device.name, await edit(device, index));
  await deleteTodo(f.devices.at(-1)!, FIRST_TODO);
  return ended(f, maker, edited);
}

/** The fleet synced until nothing changes, and what it then holds. */
export async function ended(f: Fleet, maker: { device: Device; started: Started } | null, edited: Map<string, Edited>): Promise<Played> {
  const end = await converge(f);
  return {
    maker: maker ? { kind: maker.device.kind, name: maker.device.name, started: maker.started } : null,
    end,
    edited,
    devices: f.devices.map((device) => ({ name: device.name, kind: device.kind, id: device.rt.device.deviceId })),
  };
}

/** Two kinds share a backend. */
export const share = (a: DeviceKind, b: DeviceKind): boolean => (KINDS[a].icloud && KINDS[b].icloud) || (KINDS[a].relay && KINDS[b].relay);

/** The events `origin` made (its ratings and the undo), as `played` kept them. */
export const madeBy = (played: Played, origin: string): string[] => {
  const made = played.edited.get(origin);
  return made ? [...made.rated, ...(made.undone ? [made.undone] : [])] : [];
};

const diff = (a: Held, b: Held) => {
  const only = (x: unknown[], y: unknown[]) => x.map((row) => JSON.stringify(row)).filter((row) => !y.map((one) => JSON.stringify(one)).includes(row));
  return { first: [...only(a.rows, b.rows), ...only(a.seen, b.seen)], other: [...only(b.rows, a.rows), ...only(b.seen, a.seen)] };
};

/** Rows, acknowledgments, the deletion and every edited to-do are the same on every device (throws with what differs). */
export function sameRows(played: Played): { rows: { kind: string; value: string; deleted: number }[] } {
  const [first, ...rest] = [...played.end.held.values()];
  for (const other of rest) {
    if (JSON.stringify([other.rows, other.seen]) !== JSON.stringify([first!.rows, first!.seen])) {
      const names = [...played.end.held.keys()];
      throw new Error(`rows or acknowledgments differ between ${names[0]} and ${names[1 + rest.indexOf(other)]} after ${played.end.rounds} rounds: ${JSON.stringify(diff(first!, other))}`);
    }
  }
  return { rows: first!.rows as { kind: string; value: string; deleted: number }[] };
}
