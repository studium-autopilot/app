/**
 * Where `pair` (`local.e2e.ts`) records the link it made, as soon as the link exists (docs/connector.md › Deploying): its id in
 * the output, its credential in the state file (the deploy script's exit trap deletes the link with it), and, in the deploy's
 * run, its id in the ledger (step 6 finds the e2e's links by it, also those of a run killed meanwhile). Each is written whatever
 * happened to the one before: when one write fails the others still name the link, so none is made without a word.
 */
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";

export interface LinkRecords {
  /** The state file (E2E_STATE). */
  state: string;
  /** The deploy script's ledger (E2E_LEDGER); empty when the run isn't the deploy's (Philip's demo link). */
  ledger: string;
  log(line: string): void;
}

/** The link `id` with the state file's first contents `state`: the id printed first, then the state file, then the ledger. */
export function recordLink(records: LinkRecords, id: string, state: string, now: Date): void {
  records.log(`link ${id}`);
  try {
    writeFileSync(records.state, state);
  } finally {
    if (records.ledger) appendLine(records.ledger, `${id} ${now.toISOString()}`);
  }
}

/**
 * `line` on a line of its own. A ledger saved by hand without its last newline would take it into its last line, and step 6
 * would read only the id before it (the verification of 21.11.2026, F2-2).
 */
function appendLine(file: string, line: string): void {
  const before = existsSync(file) ? readFileSync(file) : new Uint8Array();
  const apart = before.length > 0 && before[before.length - 1] !== 0x0a ? "\n" : "";
  appendFileSync(file, `${apart}${line}\n`);
}
