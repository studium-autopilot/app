import type { Connection } from "@studium-autopilot/connector/client";
import type { SFSymbol } from "expo-symbols";
import { router } from "expo-router";
import { useEffect } from "react";
import { Alert } from "react-native";
import { useActions, useSnapshotSelector } from "../../state/store";
import { setupToResume } from "../../state/assistantSetup";
import { useNow } from "../model/useNow";
import { choiceNamed, GUIDES } from "./assistantGuide";
import {
  connectionDetail,
  connectionName,
  deletionDay,
  cardPackLine,
  documentTextLine,
  failureText,
  placesFull,
  placesFullLine,
  transferLine,
} from "./assistantText";
import { Button, RowGroup, SettingRow, useToast } from "../../ui";

const KIND_SYMBOL: Record<Connection["kind"], SFSymbol> = {
  web: "globe",
  local: "laptopcomputer",
  registered: "questionmark.circle",
};

const CONSENT = "/ki-assistent?lesen=1";

/**
 * Einstellungen › KI-Assistenten (docs/connector.md, the app side): off, a row that opens the consent sheet; linked, the
 * connections as the server last listed them (a new one marked until the student says it was them, one that ended unseen until
 * seen), each with Trennen, the row for a further assistant, what goes to the server and until when it keeps it, and "Alle trennen
 * und löschen". The page asks the server for the connections when it opens.
 */
export function AssistantSettings() {
  const connector = useSnapshotSelector((s) => s.connector);
  const actions = useActions();
  const toast = useToast();
  const { today, ms } = useNow();
  const { linked } = connector;
  useEffect(() => {
    if (linked) void actions.connector.refreshConnections();
  }, [actions, linked]);

  const end = async (connection: Connection) => {
    if (!(await actions.connector.endConnection(connection.id))) toast({ text: failureText("offline", null) });
  };
  const ask = (connection: Connection) => {
    const name = connectionName(connection);
    if (connection.ended !== null) {
      Alert.alert(name, connectionDetail(connection, today), [
        { text: "Verstanden", onPress: () => void actions.connector.confirmConnection(connection.id) },
      ]);
    } else if (connection.new) {
      Alert.alert(`Neue Verbindung: ${name}`, "Warst du das?", [
        { text: "Nein, trennen", style: "destructive", onPress: () => void end(connection) },
        { text: "Ja", onPress: () => void actions.connector.confirmConnection(connection.id) },
      ]);
    } else {
      Alert.alert(`${name} trennen?`, "Dein Assistent kann dein Studium danach nicht mehr lesen.", [
        { text: "Abbrechen", style: "cancel" },
        { text: "Trennen", style: "destructive", onPress: () => void end(connection) },
      ]);
    }
  };
  const deleteAll = () =>
    Alert.alert(
      "Alle trennen und löschen?",
      "Das beendet jede Verbindung und löscht deine Daten auf dem Server. Sicherungen bei Cloudflare halten sie noch bis zu 7 Tage.",
      [
        { text: "Abbrechen", style: "cancel" },
        {
          text: "Löschen",
          style: "destructive",
          onPress: () =>
            void actions.connector
              .disconnectAll()
              .then((result) =>
                toast({ text: result === "deleted" ? "Gelöscht." : "Wird gelöscht, sobald du online bist." }),
              ),
        },
      ],
    );

  const full = placesFull(connector.connections, connector.maxConnections);
  const begun = choiceNamed(setupToResume(connector, ms)?.choice ?? "");
  const connect = (
    <SettingRow
      symbol="plus.circle"
      title={
        begun
          ? `${GUIDES[begun].name} weiter verbinden`
          : connector.connections.length
            ? "Weiteren Assistenten verbinden"
            : "Assistenten verbinden"
      }
      detail={
        !connector.available
          ? "Auf diesem Gerät nicht möglich"
          : full
            ? placesFullLine(connector.maxConnections)
            : begun
              ? "Geht dort weiter, wo du aufgehört hast"
              : "Claude, ChatGPT oder einen anderen"
      }
      tone="accent"
      disabled={!connector.available || full}
      onPress={() => router.push("/ki-assistent")}
    />
  );
  const consent = (
    <SettingRow symbol="eye" title="Was dein Assistent darf" active={false} onPress={() => router.push(CONSENT)} />
  );

  if (!linked) {
    return (
      <>
        <RowGroup>
          {connect}
          {consent}
        </RowGroup>
        {connector.deleting ? (
          <RowGroup>
            <SettingRow
              symbol="trash"
              title="Alte Verbindung"
              state="Wird gelöscht"
              detail="Sobald du online bist"
              chevron={false}
            />
          </RowGroup>
        ) : null}
      </>
    );
  }
  const transfer = transferLine(connector, ms, today);
  const text = connector.text ? documentTextLine(connector.text, today) : null;
  const cards = connector.cards ? cardPackLine(connector.cards, today) : null;
  return (
    <>
      <RowGroup label="Verbindungen">
        {connector.connections.map((connection) => (
          <SettingRow
            key={connection.id}
            symbol={connection.ended !== null ? "exclamationmark.triangle" : KIND_SYMBOL[connection.kind]}
            title={connectionName(connection)}
            detail={connectionDetail(connection, today)}
            {...(connection.new ? { state: "Neu", tone: "warn" as const } : {})}
            active={connection.ended === null}
            chevron={false}
            onPress={() => ask(connection)}
          />
        ))}
        {connect}
      </RowGroup>
      <RowGroup label="Daten">
        <SettingRow
          symbol="arrow.up.circle"
          title={transfer.text}
          tone={transfer.warn ? "warn" : "muted"}
          chevron={false}
        />
        {text ? (
          <SettingRow
            symbol="doc.text.magnifyingglass"
            title={text.title}
            detail={text.detail}
            tone={text.warn ? "warn" : "muted"}
            chevron={false}
          />
        ) : null}
        {cards ? (
          <SettingRow
            symbol="rectangle.stack"
            title={cards.title}
            detail={cards.detail}
            tone={cards.warn ? "warn" : "muted"}
            chevron={false}
          />
        ) : null}
        {connector.deletedAfter !== null ? (
          <SettingRow
            symbol="calendar.badge.clock"
            title="Auf dem Server bis"
            state={deletionDay(connector.deletedAfter, today)}
            detail="Jede Übertragung verlängert es um 30 Tage"
            chevron={false}
          />
        ) : null}
        {consent}
      </RowGroup>
      <Button label="Alle trennen und löschen" variant="quiet" destructive onPress={deleteAll} />
    </>
  );
}
