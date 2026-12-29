import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert, Linking, StyleSheet, View } from "react-native";
import { useAsyncAction } from "../../runtime/useAsyncAction";
import { notionPageOpen, takeNotionReturn, useNotionReturn } from "../../runtime/notionReturn";
import { shallowEqual, useActions, useSnapshotSelector } from "../../state/store";
import { useNow } from "../model/useNow";
import { ConsentRows } from "./ConsentRows";
import {
  educationHint,
  NOTION_CONSENT,
  NOTION_EDUCATION_URL,
  NOTION_FAILURE,
  NOTION_LEAD,
  NOTION_PARTS,
  notionStatus,
  partDetail,
} from "./notionText";
import { Button, RowGroup, SettingRow, SPACE, Txt, useLayout, useToast } from "../../ui";

/**
 * Einstellungen › Notion. Not connected: what goes there, the documents alone unless the student adds more, what connecting means
 * and one button; the student allows the access in the browser and is back on this page, which takes the answer. Connected: the
 * same switches, the way into each database, how current they are with what mends a problem, and the way out.
 */
export function NotionSettings() {
  const { notion, demo } = useSnapshotSelector((s) => ({ notion: s.notion, demo: s.demo }), shallowEqual);
  const actions = useActions();
  const toast = useToast();
  const { busy, run, alive } = useAsyncAction<"start" | "finish" | "leave">();
  const [failure, setFailure] = useState<string | null>(null);
  const back = useNotionReturn();

  // Covered by another page, this one leaves the answer to the one the link opens.
  const [shown, setShown] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setShown(true);
      const close = notionPageOpen();
      return () => {
        setShown(false);
        close();
      };
    }, []),
  );
  const connect = useCallback(async () => {
    setFailure(null);
    const done = await run("start", () => actions.notion.startConnect());
    if (done.ran && alive() && done.value.kind === "failed") setFailure(NOTION_FAILURE[done.value.reason]);
  }, [actions, alive, run]);
  useEffect(() => {
    if (!shown || back === null || busy !== null) return;
    const answer = takeNotionReturn();
    if (answer === null) return;
    void run("finish", () => actions.notion.finishConnect(answer)).then((done) => {
      if (!done.ran || !alive() || done.value.kind === "ignored") return;
      setFailure(done.value.kind === "failed" ? NOTION_FAILURE[done.value.reason] : null);
    });
  }, [shown, back, busy, actions, alive, run]);

  if (!notion.available)
    return (
      <RowGroup>
        <SettingRow
          symbol="iphone"
          title="Noch nicht in der Windows-App"
          detail="Verbinde Notion in der App auf deinem Handy oder Tablet. Deine Unterlagen siehst du dann überall, wo du Notion nutzt."
          active={false}
        />
      </RowGroup>
    );
  if (!notion.connected)
    return <Connect demo={demo} paused={notion.paused} busy={busy !== null} failure={failure} onConnect={connect} />;

  const leave = () =>
    Alert.alert(
      "Verbindung trennen?",
      "Die App gleicht nichts mehr ab. Was in deinem Notion liegt, bleibt mit deinen Notizen dort.",
      [
        { text: "Abbrechen", style: "cancel" },
        {
          text: "Trennen",
          style: "destructive",
          onPress: () =>
            void run("leave", () => actions.notion.disconnect()).then((done) => {
              if (done.ran)
                toast({
                  text: done.value
                    ? "Verbindung getrennt."
                    : "Getrennt. Notion war nicht erreichbar: Entferne den Zugriff dort unter „Verbindungen“.",
                });
            }),
        },
      ],
    );
  return (
    <>
      <Status failure={failure} busy={busy !== null} onConnect={connect} />
      <Button label="Verbindung trennen" variant="quiet" destructive disabled={busy !== null} onPress={leave} />
    </>
  );
}

/** Why connecting stopped, read out by VoiceOver and TalkBack as it appears. */
function Failure({ text }: { text: string | null }) {
  const { pad } = useLayout();
  return text === null ? null : (
    <View accessibilityLiveRegion="polite" style={{ paddingHorizontal: pad }}>
      <Txt variant="body" tone="bad">
        {text}
      </Txt>
    </View>
  );
}

/** What goes to Notion, one switch each. */
function Parts() {
  const notion = useSnapshotSelector((s) => s.notion);
  const actions = useActions();
  return (
    <RowGroup label="Was nach Notion geht">
      {NOTION_PARTS.map(({ name, title, detail, symbol }) => (
        <SettingRow
          key={name}
          symbol={symbol}
          title={title}
          detail={partDetail(name, detail, notion)}
          active={notion.parts[name].on}
          toggle={{ value: notion.parts[name].on, onChange: (on) => void actions.notion.setNotionPart(name, on) }}
        />
      ))}
    </RowGroup>
  );
}

function Status({ failure, busy, onConnect }: { failure: string | null; busy: boolean; onConnect: () => void }) {
  const notion = useSnapshotSelector((s) => s.notion);
  const actions = useActions();
  const { today } = useNow();
  const status = notionStatus(notion, today);
  const { fix } = status;
  const education = educationHint(notion);
  const there = NOTION_PARTS.flatMap(({ name, title, symbol }) => {
    const { url } = notion.parts[name];
    return url ? [{ name, title, symbol, url }] : [];
  });
  return (
    <>
      <Parts />
      {there.length ? (
        <RowGroup label="In Notion öffnen">
          {there.map(({ name, title, url }) => (
            <SettingRow
              key={name}
              symbol="arrow.up.forward.app"
              title={title}
              chevron={false}
              onPress={() => void Linking.openURL(url)}
            />
          ))}
        </RowGroup>
      ) : null}
      <RowGroup>
        <SettingRow
          symbol={status.warn ? "exclamationmark.triangle" : "arrow.triangle.2.circlepath"}
          title="Abgleich"
          detail={status.text}
          tone={status.warn ? "warn" : "muted"}
          active={!notion.paused}
        />
        {fix ? (
          <SettingRow
            symbol="arrow.clockwise"
            title={fix.title}
            tone="accent"
            chevron={false}
            disabled={busy}
            onPress={() => (fix.kind === "connect" ? onConnect() : void actions.notion.syncNow())}
          />
        ) : null}
        {education ? (
          <SettingRow
            symbol="graduationcap"
            title="Education Plan holen"
            detail={education}
            chevron={false}
            onPress={() => void Linking.openURL(NOTION_EDUCATION_URL)}
          />
        ) : null}
      </RowGroup>
      <Failure text={failure} />
    </>
  );
}

function Connect({
  demo,
  paused,
  busy,
  failure,
  onConnect,
}: {
  demo: boolean;
  paused: boolean;
  busy: boolean;
  failure: string | null;
  onConnect: () => void;
}) {
  const { pad } = useLayout();
  return (
    <>
      <Txt variant="body" style={{ paddingHorizontal: pad }}>
        {NOTION_LEAD}
      </Txt>
      <Parts />
      <ConsentRows groups={NOTION_CONSENT} />
      <View style={styles.end}>
        <Failure text={failure} />
        {paused ? (
          <>
            <Txt variant="body" tone="muted" style={{ paddingHorizontal: pad }}>
              {demo ? "Nicht im Demo-Modus." : NOTION_FAILURE["signed-out"]}
            </Txt>
            {demo ? null : <Button label="Uni-Login" wide onPress={() => router.push("/uni-login")} />}
          </>
        ) : (
          <Button label="Zustimmen und verbinden" variant="main" wide busy={busy} disabled={busy} onPress={onConnect} />
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  end: { gap: SPACE.m },
});
