/**
 * The creation gate (design §3b): what a device must prove to create a space. Each kind is its own gate with its own switch; the
 * Worker passes only the gates that are on, and `POST /v1/sync/space` dispatches on the proof's kind. A genuine-install proof is
 * an `attestedGate` over the connector's attester of its kind, the same the link gate asks; `open` (`openGate`) is a proof of work
 * that proves no install, behind its own switch and pool. Joins never meet a gate: a member vouches for the new device by giving
 * it a code. A device that joins may attest itself all the same, which lifts an `open` space's limits (`members.ts`).
 */

/**
 * What the gate let in: `attested` a genuine install of the app; `open` only work spent, a space limited until an attested device
 * joins (docs/relay.md › Limits); `invited` the Worker's invite (e2e and tests, never a build).
 */
export type SpaceClass = "attested" | "open" | "invited";

export type GateVerdict = { ok: true; class: SpaceClass } | { ok: false; reason: string };

export interface CreationRequest {
  /**
   * What the proof covers: the challenge, which names the space, and the hash of the device's token T, under the step's own
   * label (`spaceClientData` to create, `joinClientData` to attest a join), so a proof made for one step is refused at the other.
   */
  clientData: string;
  /** The body's `proof`, its `kind` this gate's. */
  proof: Record<string, unknown>;
}

export interface SpaceGate {
  kind: string;
  verify(request: CreationRequest): Promise<GateVerdict>;
  /** What the challenge's answer tells the device besides the challenge (`open`: the work's terms). */
  terms?: Record<string, unknown>;
}
