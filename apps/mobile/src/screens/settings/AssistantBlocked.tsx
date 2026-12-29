import type { Connection } from "@studium-autopilot/connector/client";
import { View } from "react-native";
import { Button, RowGroup, SettingRow, SPACE, Txt, useLayout } from "../../ui";
import { connectionDetail, connectionName, placesFullLine } from "./assistantText";

/** Connections that ended before the student saw them: shown and acknowledged before a new code (docs/connector.md). */
export function EndedUnseen({
  ended,
  today,
  onSeen,
}: {
  ended: readonly Connection[];
  today: string;
  onSeen: () => void;
}) {
  const { pad } = useLayout();
  return (
    <>
      <RowGroup label="Beendet, bevor du es gesehen hast">
        {ended.map((connection) => (
          <SettingRow
            key={connection.id}
            symbol="exclamationmark.triangle"
            tone="warn"
            title={connectionName(connection)}
            detail={connectionDetail(connection, today)}
            chevron={false}
          />
        ))}
      </RowGroup>
      <Note text="Wenn du das nicht warst, hat jemand deinen Code benutzt. Gib Codes nie weiter." pad={pad} />
      <Button label="Verstanden, Code anzeigen" variant="main" wide onPress={onSeen} />
    </>
  );
}

/** Every place of the link is taken. */
export function PlacesFull({ maxConnections }: { maxConnections: number }) {
  const { pad } = useLayout();
  return (
    <Note
      text={`${placesFullLine(maxConnections)}. Trenne erst eine Verbindung in Einstellungen › KI-Assistenten.`}
      pad={pad}
    />
  );
}

/** One sentence where the sheet can't go on: why, and what to do. */
export function Note({ text, pad, warn = false }: { text: string; pad: number; warn?: boolean }) {
  return (
    <View style={{ paddingHorizontal: pad, gap: SPACE.xs }}>
      <Txt variant="body" tone={warn ? "warn" : "muted"}>
        {text}
      </Txt>
    </View>
  );
}
