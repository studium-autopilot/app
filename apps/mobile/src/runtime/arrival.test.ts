import { afterEach, expect, it } from "vitest";
import { arrivalOver, endArrival, noteStart, raiseArrival } from "./arrival";

afterEach(() => {
  raiseArrival();
  endArrival();
});

/** Whether `work` is done by now. */
async function done(work: Promise<unknown>): Promise<boolean> {
  let over = false;
  void work.then(() => (over = true));
  await new Promise((resolve) => setImmediate(resolve));
  return over;
}

it("has nothing to wait for without a first start (a launch, a restore from another device)", async () => {
  raiseArrival();
  expect(await done(arrivalOver())).toBe(true);
});

it("is over only once the cover has lifted, from the press that ends the first start on", async () => {
  noteStart("Lena");
  const over = arrivalOver();
  expect(await done(over)).toBe(false);
  raiseArrival();
  expect(await done(over)).toBe(false);
  endArrival();
  expect(await done(over)).toBe(true);
  // One start, one arrival.
  raiseArrival();
  expect(await done(arrivalOver())).toBe(true);
});

it("gives the student a moment with Heute before the system asks them anything", async () => {
  noteStart("Lena");
  expect(raiseArrival()).toBe(true);
  endArrival(20);
  const over = arrivalOver();
  expect(await done(over)).toBe(false);
  await new Promise((resolve) => setTimeout(resolve, 40));
  expect(await done(over)).toBe(true);
});
