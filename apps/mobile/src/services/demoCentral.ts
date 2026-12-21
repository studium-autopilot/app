/**
 * Demo mode reads the central-data snapshot bundled with packages/demo (10.11.2026) instead of fetching: nothing leaves the
 * device. The result has the same shape as `fetchCentralData`'s and is keyed by the snapshot's manifest checksums, so storing it
 * runs through the same reader and code as live data (`applyCentral`).
 */
import {
  berlinToday,
  CENTRAL_FILE_NAMES,
  parseManifest,
  type CentralFileName,
  type CentralFileOutcomes,
  type Clock,
  type FileOutcome,
} from "@studium-autopilot/core";
import {
  EDGE_NOTICE,
  edgeCentralFile,
  worstCentralFile,
  type CentralScenario,
  type DemoVariant,
} from "@studium-autopilot/demo";
import angebote from "@studium-autopilot/demo/data/central-v1/angebote.json";
import kapitel from "@studium-autopilot/demo/data/central-v1/kapitel.json";
import literatur from "@studium-autopilot/demo/data/central-v1/literatur.json";
import manifest from "@studium-autopilot/demo/data/central-v1/manifest.json";
import quellen from "@studium-autopilot/demo/data/central-v1/quellen.json";
import semester from "@studium-autopilot/demo/data/central-v1/semester.json";
import termine from "@studium-autopilot/demo/data/central-v1/termine.json";
import veranstaltungen from "@studium-autopilot/demo/data/central-v1/veranstaltungen.json";
import type { CentralSource } from "./central";

/** The snapshot's files, as the bundler hands them over (parsed); also what the web harness's `saCentral=bundled` serves. */
export const DEMO_CENTRAL_FILES: Readonly<Record<CentralFileName, unknown>> = {
  "termine.json": termine,
  "semester.json": semester,
  "veranstaltungen.json": veranstaltungen,
  "kapitel.json": kapitel,
  "angebote.json": angebote,
  "literatur.json": literatur,
  "quellen.json": quellen,
};

/** The snapshot's manifest, parsed. */
export const DEMO_CENTRAL_MANIFEST: unknown = manifest;

export const demoCentralSource: CentralSource = async (applied) => {
  const read = parseManifest(manifest);
  if (!read.ok) return { kind: "failed", error: { kind: "rejected", reason: read.reason } };
  const outcome = (name: CentralFileName): FileOutcome => {
    const listed = read.manifest.files[name];
    if (!listed || DEMO_CENTRAL_FILES[name] === undefined) return { status: "absent" };
    if (applied[name] === listed.sha256) return { status: "unchanged", sha256: listed.sha256 };
    return { status: "updated", sha256: listed.sha256, json: DEMO_CENTRAL_FILES[name] };
  };
  const files = Object.fromEntries(CENTRAL_FILE_NAMES.map((name) => [name, outcome(name)])) as CentralFileOutcomes;
  return { kind: "ok", manifest: read.manifest, files };
};

/**
 * The snapshot as the demo's variant has it (web harness only, `AppStoreDeps.demoVariant`): the worst case adds copies of its
 * longest dates in the coming days (`worstCentralFile`), the edge case the manifest's notice and its rarer entries
 * (`edgeCentralFile`). With a scenario (web harness only, `saCentral`; the caller passes it once the demo student synced) the
 * manifest says instead that the emergency stop is set (`paused`), or it can't be read (`stale`: a broken export, which keeps
 * the data and is no refresh problem).
 */
export function demoCentralSourceOf(
  variant: DemoVariant | undefined,
  clock: Clock,
  scenario?: CentralScenario,
): CentralSource {
  const source = variantSourceOf(variant, clock);
  if (!scenario) return source;
  return async (applied) => {
    const result = await source(applied);
    if (result.kind !== "ok") return result;
    return scenario === "paused"
      ? { kind: "paused", manifest: { ...result.manifest, paused: true } }
      : { kind: "failed", error: { kind: "json" } };
  };
}

function variantSourceOf(variant: DemoVariant | undefined, clock: Clock): CentralSource {
  if (variant?.data !== "worst" && variant?.data !== "edge") return demoCentralSource;
  const edit = variant.data === "worst" ? worstCentralFile : edgeCentralFile;
  return async (applied) => {
    const result = await demoCentralSource(applied);
    if (result.kind !== "ok") return result;
    const today = berlinToday(clock);
    const edited = (name: CentralFileName, outcome: FileOutcome): FileOutcome =>
      outcome.status === "updated" ? { ...outcome, json: edit(name, outcome.json, today) } : outcome;
    const files = Object.fromEntries(
      CENTRAL_FILE_NAMES.map((name) => [name, edited(name, result.files[name])]),
    ) as CentralFileOutcomes;
    const manifest = variant.data === "edge" ? { ...result.manifest, notice: EDGE_NOTICE } : result.manifest;
    return { ...result, manifest, files };
  };
}
