/**
 * The relay's budgets against Cloudflare's free plan (design §3a, layer 1; docs/relay.md › Budgets and the brake): each shared
 * daily limit gives the relay exactly 30 %, so the connector keeps 70 %, and each of R2's caps fits beside the connector's own worst
 * case, over the 31 days a billing month can span, at or below the free limit. A budget raised in `budgets.ts`, or a connector cap
 * raised in its package, fails here before it could bill.
 */
import { describe, expect, it } from "vitest";
import { MAX_LINKS, MAX_TEXT_PACK_BYTES } from "@studium-autopilot/connector";
import { BUDGETS, LIMITS, OPEN } from "@studium-autopilot/relay/server";
// The connector's R2 caps, from their own modules: the package exports neither, as nothing but this check needs them outside.
import { TEXTS_PER_DAY } from "../../../packages/connector/src/app/textApi";
import { R2_READS_PER_DAY } from "../../../packages/connector/src/text/readBudget";
import { FREE_LIMITS } from "./healthRules";

/** R2's operations are free per month; a month's 31 days at every day's cap must fit. */
const MONTH_DAYS = 31;
const share = (limit: number) => (limit * 3) / 10;

describe("the relay's budgets", () => {
  it("are exactly 30 % of each shared daily limit", () => {
    expect(BUDGETS.requests).toBe(share(FREE_LIMITS.requests));
    expect(BUDGETS.rowsWritten).toBe(share(FREE_LIMITS.d1RowsWritten));
    expect(BUDGETS.rowsRead).toBe(share(FREE_LIMITS.d1RowsRead));
    // The unauthenticated requests are a part of the relay's requests, not more.
    expect(BUDGETS.unauthenticated).toBeLessThan(BUDGETS.requests);
  });

  it("keep R2 within its free limits beside the connector's worst case", () => {
    const connector = {
      classA: MAX_LINKS * TEXTS_PER_DAY * MONTH_DAYS,
      classB: R2_READS_PER_DAY * MONTH_DAYS,
      bytes: MAX_LINKS * MAX_TEXT_PACK_BYTES,
    };
    // The worst cases docs/connector.md › R2's free tier names.
    expect(connector).toEqual({ classA: 558_000, classB: 9_300_000, bytes: 9_000_000_000 });
    expect(BUDGETS.classA * MONTH_DAYS + connector.classA).toBeLessThanOrEqual(FREE_LIMITS.r2ClassA);
    expect(BUDGETS.classB * MONTH_DAYS + connector.classB).toBeLessThanOrEqual(FREE_LIMITS.r2ClassB);
    expect(BUDGETS.bytes + connector.bytes).toBeLessThanOrEqual(FREE_LIMITS.r2Bytes);
  });

  it("hold the open gate's pool at its worst inside them: every open space standing at its bytes and PUTs", () => {
    // Anyone with a processor can fill the pool (docs/relay.md › Creating a space): its spaces must not take the relay's storage
    // or a day's PUTs from the attested ones, nor stop more than their own creations.
    expect(OPEN.atOnce * OPEN.spaceBytes).toBeLessThan(LIMITS.relayBytes);
    expect(OPEN.atOnce * OPEN.spacePuts).toBeLessThan(BUDGETS.classA);
    expect(OPEN.spaceBytes).toBeLessThan(LIMITS.spaceBytes);
    expect(OPEN.spacePuts).toBeLessThan(LIMITS.spacePuts);
    // Its creations write 4 rows each (relayRows.test.ts) and count apart from the attested 50, which brake new devices.
    expect(OPEN.perDay * 4).toBeLessThan(BUDGETS.rowsWritten / 100);
  });
});
