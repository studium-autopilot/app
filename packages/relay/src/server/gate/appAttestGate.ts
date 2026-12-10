/**
 * Gate `app-attest` (iPhone, iPad): the attested gate over the connector's App Attest attester for the app's id. The proof is
 * `{kind: "app-attest", key_id, object}`, both standard base64 as Apple's frameworks write them.
 */
import { appAttester, type AppAttestConfig, type Platform } from "@studium-autopilot/connector";
import type { Clock } from "@studium-autopilot/core";
import { attestedGate } from "./attestedGate";
import type { SpaceGate } from "./gate";

export const appAttestGate = (deps: { platform: Platform; clock: Clock; config: AppAttestConfig }): SpaceGate =>
  attestedGate({ platform: deps.platform, clock: deps.clock, attester: appAttester(deps.platform, deps.config) });
