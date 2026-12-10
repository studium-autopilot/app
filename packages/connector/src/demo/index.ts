/**
 * The demo student, a separate entry (`@studium-autopilot/connector/demo`): dev mode, tests and the local end-to-end run use it,
 * the production Worker never imports it, so the demo world is not in its bundle (`apps/connector/src/bundle.test.ts`).
 */
export { demoAgentSnapshot, type DemoCentralFiles } from "./demoSnapshot";
