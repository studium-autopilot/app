import { expect, it } from "vitest";
import type { DateChange } from "./dateChanges";
import { dateChangesTarget } from "./notificationTarget";

const change = (id: string) => ({ item: { event: { id } } }) as unknown as DateChange;

it("one moved date opens the date, several open Termine with the way back in its head", () => {
  expect(dateChangesTarget([change("own:a b")]).route).toBe("/termine/own%3Aa%20b");
  expect(dateChangesTarget([change("a"), change("b")]).route).toBe("/termine?von=link");
});
