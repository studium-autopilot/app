import { expect, it } from "vitest";
import { topicState, type TopicStateInput } from "./topics";

const row = (notifications: TopicStateInput["notifications"]) =>
  topicState("mitteilungen", { notifications } as TopicStateInput)?.text ?? null;

it("says An or Aus for Mitteilungen only once the system has answered", () => {
  expect(row("unknown")).toBeNull();
  expect([row("on"), row("off"), row("undetermined"), row("denied")]).toEqual(["An", "Aus", "Aus", "Aus"]);
});
