import type { Connection } from "@studium-autopilot/connector/client";
import { useState } from "react";
import { Row, RowGroup } from "../../ui";
import { GUIDES, OPTIONAL_CHOICES, STANDARD_CHOICES } from "./assistantGuide";
import type { AssistantChoice } from "./assistantGuideTypes";
import { needsComputer, thisDevice } from "./assistantSteps";
import { deviceWord } from "./deviceWord";

/**
 * The guide's first step: which assistant, so the pictures and steps after it are that one's. The everyday assistants stand under
 * where they can be set up, this device or only a computer, each with what it needs, so nobody finds out in step 3; one that is
 * connected already says so. Developer tools and generic MCP clients stay folded under "Weitere Programme (optional)" so students
 * don't think they need a terminal.
 */
export function AssistantPick({
  connections,
  onPick,
}: {
  connections: readonly Connection[];
  onPick: (choice: AssistantChoice) => void;
}) {
  const [moreOpen, setMoreOpen] = useState(false);
  const device = deviceWord();
  const connected = (host: string | undefined) =>
    host !== undefined &&
    connections.some(({ kind, client, ended }) => kind === "web" && client === host && ended === null);
  const rows = (choices: readonly AssistantChoice[]) =>
    choices.map((choice) => (
      <Row
        key={choice}
        title={GUIDES[choice].name}
        {...(connected(GUIDES[choice].host) ? { pills: [{ label: "Verbunden", tone: "good" as const }] } : {})}
        meta={GUIDES[choice].needs}
        end={{ kind: "chevron" }}
        onPress={() => onPick(choice)}
      />
    ));
  const away = STANDARD_CHOICES.filter((choice) => needsComputer(GUIDES[choice].place, device));
  return (
    <>
      <RowGroup label={`Geht auf ${thisDevice(device)}`}>
        {rows(STANDARD_CHOICES.filter((choice) => !away.includes(choice)))}
      </RowGroup>
      {away.length ? <RowGroup label="Braucht einen Computer">{rows(away)}</RowGroup> : null}
      <RowGroup>
        <Row
          title="Weitere Programme (optional)"
          meta="Für Entwickler-Tools wie Claude Code, Codex, Antigravity oder andere MCP-Apps"
          expanded={moreOpen}
          onPress={() => setMoreOpen((open) => !open)}
        />
        {moreOpen ? rows(OPTIONAL_CHOICES) : null}
      </RowGroup>
    </>
  );
}
