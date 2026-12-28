import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert, Linking, StyleSheet, View } from "react-native";
import { useAsyncAction } from "../../runtime/useAsyncAction";
import { notionPageOpen, takeNotionReturn, useNotionReturn } from "../../runtime/notionReturn";
import { shallowEqual, useActions, useSnapshotSelector } from "../../state/store";
import { useNow } from "../model/useNow";
import { ConsentRows } from "./ConsentRows";
import { NOTION_CONSENT, NOTION_FAILURE, NOTION_LEAD, notionStatus } from "./notionText";
import { Button, RowGroup, SettingRow, SPACE, Txt, useLayout, useToast } from "../../ui";

/**
 * Einstellungen › Notion. Not connected: what connecting means and one button; the student allows the access in the browser and
 * is back on this page, which takes the answer. Connected: the page in Notion, the switch with how current it is, what mends a
 * problem while there is one, and the way out.
 */
export function NotionSettings() {
  const { notion, demo } = useSnapshotSelector((s) => ({ notion: s.notion, demo: s.demo }), shallowEqual);
  const actions = useActions();
  const toast = useToast();
  const { busy, run, alive } = useAsyncAction<"start" | "finish" | "leave">();
  const [failure, setFailure] = useState<string | null>(null);
  const back = useNotionReturn();

  useEffect(notionPageOpen, []);
  const connect = useCallback(async () => {
    setFailure(null);
    const done = await run("start", () => actions.notion.startConnect());
    if (done.ran && alive() && done.value.kind === "failed") setFailure(NOTION_FAILURE[done.value.reason]);
  }, [actions, alive, run]);
  useEffect(() => {
    if (back === null || busy !== null) return;
    const answer = takeNotionReturn();
    if (answer === null) return;
    void run("finish", () => actions.notion.finishConnect(answer)).then((done) => {
      if (!done.ran || !alive()) return;
      setFailure(done.value.kind === "failed" ? NOTION_FAILURE[done.value.reason] : null);
    });
  }, [back, busy, actions, alive, run]);

  if (!notion.available)
    return (
      <RowGroup>
        <SettingRow
          symbol="iphone"
          title="Noch nicht in der Windows-App"
          detail="Verbinde Notion in der App auf deinem Handy oder Tablet. Die Seite siehst du überall, wo du Notion nutzt."
          active={false}
        />
      </RowGroup>
    );
  if (!notion.connected)
    return <Connect demo={demo} paused={notion.paused} busy={busy !== null} failure={failure} onConnect={connect} />;

  const leave = () =>
    Alert.alert(
      "Verbindung trennen?",
      "Die App gleicht nichts mehr ab. Die Seite bleibt mit deinen Notizen in deinem Notion.",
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

function Status({ failure, busy, onConnect }: { failure: string | null; busy: boolean; onConnect: () => void }) {
  const notion = useSnapshotSelector((s) => s.notion);
  const actions = useActions();
  const { today } = useNow();
  const status = notionStatus(notion, today);
  const { fix } = status;
  const { pageUrl } = notion;
  const mend = () => {
    if (fix?.kind === "connect") return onConnect();
    void (fix?.kind === "again" ? actions.notion.startOver() : actions.notion.syncNow());
  };
  return (
    <>
      <RowGroup>
        {pageUrl && notion.problem !== "gone" ? (
          <SettingRow
            symbol="arrow.up.forward.app"
            title="In Notion öffnen"
            detail={notion.workspace ?? undefined}
            chevron={false}
            onPress={() => void Linking.openURL(pageUrl)}
          />
        ) : null}
        <SettingRow
          symbol={status.warn ? "exclamationmark.triangle" : "arrow.triangle.2.circlepath"}
          title="Aktuell halten"
          detail={status.text}
          tone={status.warn ? "warn" : "muted"}
          active={notion.on && !notion.paused}
          toggle={{ value: notion.on, onChange: (on) => void actions.notion.setNotionOn(on) }}
        />
        {fix ? (
          <SettingRow
            symbol="arrow.clockwise"
            title={fix.title}
            tone="accent"
            chevron={false}
            disabled={busy}
            onPress={mend}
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
