import { expect, it } from "vitest";
import { networkDataUse } from "./network";

it("passes on what Windows says, and nothing costs where it says nothing it knows", async () => {
  expect(await networkDataUse(async () => "metered")()).toBe("metered");
  expect(await networkDataUse(async () => "saving")()).toBe("saving");
  expect(await networkDataUse(async () => "something else")()).toBe("free");
  expect(await networkDataUse(() => Promise.reject(new Error("helper failed")))()).toBe("free");
  expect(await networkDataUse(null)()).toBe("free");
});
