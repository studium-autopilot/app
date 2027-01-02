/**
 * What the first start asks the university beside the login: whether ILIAS answers at all, before the student types a password,
 * and after it their degrees from Alma's page "Studienservice", matched to the app's catalogs for them to confirm. What Alma
 * said stays in memory: only the answers the student confirms are stored, as any other answer of the first start.
 */
import { matchRecordedDegree } from "@studium-autopilot/core";
import { askIliasReach } from "@studium-autopilot/uni";
import type { DegreeReading, UniReach } from "../state/connections";
import { problemOfError, problemOfRead } from "./problems";
import { accessOf, iliasReachSession, type Runtime } from "./runtime";

/** One request without login data, and none while a login is stored: that one's own requests tell. */
export async function uniReach(rt: Runtime): Promise<UniReach> {
  return rt.uni.login.stored ? "open" : askIliasReach(iliasReachSession(rt));
}

/**
 * The student's degrees, read once per login: a call while a read runs or after one that worked joins it, and only a failed one
 * asks Alma again.
 */
export function readDegrees(rt: Runtime): Promise<DegreeReading> {
  if (rt.uni.degrees) return rt.uni.degrees;
  const reading = degreesFromAlma(rt);
  rt.uni.degrees = reading;
  void reading.then(({ kind }) => {
    if (kind === "failed" && rt.uni.degrees === reading) rt.uni.degrees = null;
  });
  return reading;
}

async function degreesFromAlma(rt: Runtime): Promise<DegreeReading> {
  const access = accessOf(rt, "user");
  if (!access) return { kind: "failed", problem: "login-rejected" };
  try {
    const read = await access.alma.degrees();
    if (read.kind !== "ok") return { kind: "failed", problem: problemOfRead(read, "alma") };
    return { kind: "read", degrees: read.value.map(matchRecordedDegree) };
  } catch (error) {
    return { kind: "failed", problem: problemOfError(error, "alma") };
  }
}
