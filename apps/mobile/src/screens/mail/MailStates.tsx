import type { MailSummary } from "@studium-autopilot/uni";
import { partRuns, Txt } from "../../ui";

type StateKey = "flagged" | "hasAttachments" | "answered" | "forwarded";

const WORDS: readonly { key: StateKey; label: string }[] = [
  { key: "flagged", label: "markiert" },
  { key: "hasAttachments", label: "Anhang" },
  { key: "answered", label: "beantwortet" },
  { key: "forwarded", label: "weitergeleitet" },
];

/** What is up with a mail, in words; the mail's own page leaves out "Anhang", which it shows. */
export const mailStates = (mail: MailSummary, attachments: boolean): string[] =>
  WORDS.filter(({ key }) => mail[key] && (attachments || key !== "hasAttachments")).map(({ label }) => label);

/** The words on one line, "markiert" in its colour, with what follows them. */
export function MailStates({
  states,
  after = null,
  lines,
}: {
  states: readonly string[];
  after?: string | null;
  lines?: number;
}) {
  const runs = partRuns([...states, after], true);
  return (
    <Txt variant="meta" tone="muted" numberOfLines={lines}>
      {states.map((state, i) => (
        <Txt key={state} variant="meta" weight="semibold" tone={state === "markiert" ? "warn" : "muted"}>
          {runs[i]}
        </Txt>
      ))}
      {after}
    </Txt>
  );
}
