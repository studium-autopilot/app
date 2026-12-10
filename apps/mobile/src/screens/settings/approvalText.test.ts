import { describe, expect, it } from "vitest";
import type { ApprovalProblem } from "../../services/connector/approval";
import { approvalFull, approvalGives, approvalHead, approvalRetries, approvalStopText } from "./approvalText";

const STOPS: Exclude<ApprovalProblem, "unlinked">[] = ["unsupported", "expired", "answered", "full", "invalid", "limited", "offline", "gone", "refused"];

describe("the approval sheet's words", () => {
  // The app must name who asks exactly as the connector's consent page did (`apps/connector/src/pageFrame.ts` › clientName), so
  // a student compares the two and a different name gives a phishing link away.
  it("name the client as the consent page does: the host, a program with its publisher, where the access goes", () => {
    expect(approvalHead({ client: "claude.ai", kind: "web", to: null })).toEqual({ name: "claude.ai", lines: [] });
    expect(approvalHead({ client: "claude.ai", kind: "web", to: "claude.com" })).toEqual({ name: "claude.ai", lines: ["Der Zugang geht an: claude.com"] });
    expect(approvalHead({ client: "chatgpt.com", kind: "local", to: null })).toEqual({ name: "ein Programm auf deinem Rechner", lines: ["Herausgeber: chatgpt.com"] });
  });

  it("say what Ja gives, for a web client and a program", () => {
    expect(approvalGives({ client: "claude.ai", kind: "web" })).toBe("claude.ai kann dann dein Studium lesen und ändern, was du beim Verbinden erlaubt hast.");
    expect(approvalGives({ client: "claude.ai", kind: "local" })).toMatch(/^Das Programm von claude\.ai kann/);
  });

  it("give every reason its own sentence, and offer a try again only where one may help", () => {
    const texts = STOPS.map((problem) => approvalStopText(problem));
    expect(new Set(texts).size).toBe(STOPS.length);
    expect(STOPS.filter(approvalRetries)).toEqual(["offline", "refused"]);
    expect(approvalFull(3)).toBe("Alle 3 Plätze sind belegt. Trenne erst eine Verbindung in Einstellungen › KI-Assistenten.");
  });
});
