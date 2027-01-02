import { expect, it } from "vitest";
import type { DataUse } from "../services/dataUse";
import { desktopDataUse } from "./desktopDataUse";

it("knows the network once asked, asks again in a long refresh, and keeps the last answer when Windows gives none", async () => {
  let now = 0;
  let answers: (DataUse | null)[] = ["metered", "free", null];
  const network = {
    dataUse: async () => answers.shift() ?? Promise.reject(new Error("no answer")),
  };
  const { askDataUse, dataUse } = desktopDataUse(network, { now: () => now });

  await askDataUse();
  expect(dataUse()).toBe("metered");
  now = 29_000;
  dataUse();
  expect(answers).toHaveLength(2);

  now = 31_000;
  dataUse();
  await Promise.resolve();
  await Promise.resolve();
  expect(dataUse()).toBe("free");

  answers = [];
  await askDataUse();
  expect(dataUse()).toBe("free");
});
