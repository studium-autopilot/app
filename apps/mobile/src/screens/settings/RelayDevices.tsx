import type { SFSymbol } from "expo-symbols";
import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, AppState, View } from "react-native";
import type { Member, RelayFailure } from "../../state/relay";
import { shallowEqual, useActions, useSnapshotSelector } from "../../state/store";
import { useAsyncAction } from "../../runtime/useAsyncAction";
import { useNow } from "../model/useNow";
import { RelayCode } from "./RelayCode";
import { deviceWord } from "./deviceWord";
import { ADD_DEVICE_DETAIL, memberMeta, RELAY_CONFIRM, RELAY_FAILURE_TEXT } from "./relayText";
import { watchJoin } from "./relayWatch";
import { Button, RowGroup, SettingRow, Txt, useToast } from "../../ui";

type Code = { code: string; expiresAt: number; startedAt: number; before: ReadonlySet<string> };

const symbolOf = (label: string | null): SFSymbol =>
  label === "iPad" ? "ipad" : label === "Windows-PC" ? "desktopcomputer" : "iphone";

/**
 * `/abgleich` on a device that is set up (docs/sync.md › The relay's switch): "Gerät hinzufügen" with its code card, the devices
 * with their labels and **Entfernen**, then "Alle Geräte trennen und neu verbinden" (only where this device can set up again) and
 * "Vom Server löschen". `label` names this device; `codeAtOnce` shows a code as the sheet opens (Einstellungen' "Gerät
 * hinzufügen", and right after Einrichten).
 */
export function RelayDevices({ label, codeAtOnce }: { label: string; codeAtOnce: boolean }) {
  const { settings, clock } = useSnapshotSelector((s) => ({ settings: s.settings, clock: s.clock }), shallowEqual);
  const actions = useActions();
  const toast = useToast();
  const { today } = useNow();
  const [members, setMembers] = useState<Member[]>([]);
  const [code, setCode] = useState<Code | null>(null);
  const { busy, run, alive } = useAsyncAction<"code" | "reconnect" | "delete">();
  // The list's last answer when it wasn't one: said under the devices instead of an empty list without a word.
  const [listFailed, setListFailed] = useState<RelayFailure | null>(null);
  const [inFront, setInFront] = useState(AppState.currentState !== "background");
  const [, setTick] = useState(0);
  const seq = useRef<number | null>(null);
  const asked = useRef(false);
  const close = () => (router.canGoBack() ? router.back() : router.replace("/einstellungen/daten"));

  /** The list again; asked with the number held, so an unchanged one is a 304. True when it changed. */
  const load = useCallback(async (): Promise<Member[] | null> => {
    const listed = await actions.relay
      .relayDevices(seq.current)
      .catch(() => ({ kind: "failed", reason: "offline" }) as const);
    if (!alive()) return null;
    if (listed.kind === "failed") setListFailed(listed.reason);
    if (listed.kind !== "members") return null;
    setListFailed(null);
    seq.current = listed.seq;
    setMembers(listed.members);
    return listed.members;
  }, [actions, alive]);

  const issue = useCallback(async () => {
    const done = await run("code", () =>
      actions.relay.relayDevices(null).then(async (listed) => {
        if (listed.kind === "members" && alive()) {
          seq.current = listed.seq;
          setMembers(listed.members);
        }
        return { listed, outcome: await actions.relay.issueRelayCode(label) };
      }),
    ).catch(() => null);
    if (!alive() || (done && !done.ran)) return;
    if (!done) return toast({ text: RELAY_FAILURE_TEXT.offline });
    const issued = done.value;
    if (issued.outcome.kind === "failed") return toast({ text: RELAY_FAILURE_TEXT[issued.outcome.reason] });
    const before = new Set(issued.listed.kind === "members" ? issued.listed.members.map((member) => member.slot) : []);
    setCode({ code: issued.outcome.code, expiresAt: issued.outcome.expiresAt, startedAt: clock.now(), before });
  }, [actions, alive, clock, label, run, toast]);

  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    if (codeAtOnce) void issue();
    else void load();
  }, [codeAtOnce, issue, load]);
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => setInFront(state !== "background"));
    return () => subscription.remove();
  }, []);

  const joined = code
    ? members.filter((member) => !code.before.has(member.slot)).map((member) => member.label ?? "Neues Gerät")
    : [];
  const waiting = code !== null && joined.length === 0;
  useEffect(() => {
    if (!code || !waiting || !inFront) return;
    return watchJoin({
      startedAt: code.startedAt,
      expiresAt: code.expiresAt,
      now: () => clock.now(),
      poll: async () => ((await load()) ?? []).some((member) => !code.before.has(member.slot)),
      expired: () => setTick((t) => t + 1),
    });
  }, [code, waiting, inFront, clock, load]);

  const remove = (member: Member) => {
    const confirm = RELAY_CONFIRM.remove(member.label ?? "Dieses Gerät", deviceWord());
    Alert.alert(confirm.title, confirm.text, [
      { text: "Abbrechen", style: "cancel" },
      {
        text: confirm.action,
        style: "destructive",
        onPress: () =>
          void actions.relay.removeRelayDevice(member.slot).then((outcome) => {
            if (outcome.kind === "failed") return toast({ text: RELAY_FAILURE_TEXT[outcome.reason] });
            setMembers((held) => held.filter((one) => one.slot !== member.slot));
            void load();
          }),
      },
    ]);
  };
  const ask = (which: "reconnect" | "delete") => {
    const confirm = RELAY_CONFIRM[which];
    Alert.alert(confirm.title, confirm.text, [
      { text: "Abbrechen", style: "cancel" },
      {
        text: confirm.action,
        style: "destructive",
        onPress: () => {
          void run(which, () =>
            which === "reconnect" ? actions.relay.reconnectRelay(label) : actions.relay.deleteRelayOnServer(),
          ).then((done) => {
            if (!done.ran || !alive()) return;
            const outcome = done.value;
            if (outcome.kind === "failed") return toast({ text: RELAY_FAILURE_TEXT[outcome.reason] });
            if (which === "delete") {
              toast({ text: "Auf unserem Server gelöscht." });
              return close();
            }
            seq.current = null;
            setCode(null);
            void issue();
          });
        },
      },
    ]);
  };

  return (
    <>
      {code ? (
        <RelayCode
          code={code.code}
          expiresAt={code.expiresAt}
          now={clock.now()}
          today={today}
          joined={joined}
          renewing={busy === "code"}
          onRenew={() => void issue()}
        />
      ) : (
        <RowGroup label="Gerät hinzufügen">
          <SettingRow
            symbol="plus.circle"
            title="Code anzeigen"
            detail={ADD_DEVICE_DETAIL[deviceWord()]}
            tone="accent"
            active={false}
            chevron={false}
            onPress={() => void issue()}
            disabled={busy !== null}
          />
        </RowGroup>
      )}
      <RowGroup label="Deine Geräte">
        {members.map((member) => (
          <SettingRow
            key={member.slot}
            symbol={symbolOf(member.label)}
            title={member.label ?? "Neues Gerät"}
            detail={memberMeta(member, today)}
            active={member.self}
            chevron={false}
            {...(member.self ? {} : { state: "Entfernen", onPress: () => remove(member) })}
          />
        ))}
      </RowGroup>
      {listFailed ? (
        <Txt variant="meta" tone="warn">
          {RELAY_FAILURE_TEXT[listFailed]}
        </Txt>
      ) : null}
      <View>
        {settings.relay.canCreate ? (
          <Button
            label="Alle Geräte trennen und neu verbinden"
            variant="quiet"
            destructive
            busy={busy === "reconnect"}
            disabled={busy !== null}
            onPress={() => ask("reconnect")}
          />
        ) : null}
        <Button
          label="Vom Server löschen"
          variant="quiet"
          destructive
          busy={busy === "delete"}
          disabled={busy !== null}
          onPress={() => ask("delete")}
        />
      </View>
    </>
  );
}
