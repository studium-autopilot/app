import { SUGGESTION_LIMITS, suggestionBody, type SuggestionChannel, type SuggestionInput, type SuggestionKind } from "@studium-autopilot/core";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { useActions, useSnapshot } from "../../state/store";
import { ChoiceChips } from "../../ui/ChoiceChips";
import { MenuRow } from "../../ui/MenuRow";
import { RowGroup } from "../../ui/RowGroup";
import { Segmented } from "../../ui/Segmented";
import { SheetScreen } from "../../ui/SheetScreen";
import { Txt } from "../../ui/Text";
import { TextField } from "../../ui/TextField";
import { SPACE } from "../../ui/theme";
import { useToast } from "../../ui/Toast";
import { OTHER_PROGRAMME_LABEL, programmeName } from "./programmeText";
import { isSuggestionKind, lengthProblem, SUGGESTION_CHANNELS, SUGGESTION_KINDS, suggestionResultText } from "./suggestionText";
import { goBack } from "../../ui/navigation";
import { useAsyncAction } from "../../ui/useAsyncAction";

/** The group pull-down's choice for a source of nobody in the list. */
const OTHER_GROUP = "andere";

/**
 * "Fehlt etwas?": one request to the developer, a missing source, feature or programme, sent from inside the app without a name
 * (15's design, Philip's decisions of 09.11.). Opened with a kind and, for a source, a group. The sheet shows exactly what goes
 * out, a source or a feature with the student's programme; nothing is queued, so it keeps the text until a request arrived. A
 * missing programme starts empty under its own question, and the student's own doesn't go along (Philip, 16.11.: prefilled with
 * it, the field sent the student's programme where the missing one belongs).
 */
export function SuggestionSheet() {
  const params = useLocalSearchParams<{ kind?: string; group?: string }>();
  const { study, interests, settings } = useSnapshot();
  const actions = useActions();
  const toast = useToast();
  // A programme the app doesn't have yet in the student's words; a device that didn't ask leaves the field to them.
  const known = programmeName(study.profile, settings.programmeRequest);
  const ownProgramme = known === OTHER_PROGRAMME_LABEL ? "" : (known ?? "");
  const [kind, setKind] = useState<SuggestionKind>(isSuggestionKind(params.kind) ? params.kind : "feature");
  const [programme, setProgramme] = useState(ownProgramme);
  const [missingProgramme, setMissingProgramme] = useState("");
  const [text, setText] = useState("");
  const [group, setGroup] = useState<string>(params.group ?? OTHER_GROUP);
  const [channel, setChannel] = useState<SuggestionChannel | null>(null);
  const [where, setWhere] = useState("");
  const { busy, run, alive } = useAsyncAction();
  const sending = busy !== null;
  const [problem, setProblem] = useState<string | null>(null);
  const input: Omit<SuggestionInput, "appVersion"> = {
    kind,
    text,
    programme: kind === "programme" ? missingProgramme : programme,
    ...(kind === "source" ? { group: group === OTHER_GROUP ? undefined : group, channel: channel ?? undefined, where } : {}),
  };
  // A field still empty keeps "Senden" off; one too long says so under itself.
  const ready = suggestionBody(input).kind === "ok";
  const send = async () => {
    if (sending || !ready) return;
    setProblem(null);
    const done = await run("run", () => actions.sendSuggestion(input)).catch(() => null);
    if (!alive() || (done && !done.ran)) return;
    if (!done) return setProblem("Das ging gerade nicht. Versuch es gleich noch einmal.");
    const said = suggestionResultText(done.value);
    if (said) return setProblem(said);
    toast({ text: "Danke, ist angekommen." });
    goBack("/einstellungen");
  };
  const groupOptions = [...interests.groups.map((g) => ({ key: g.name, label: g.name })), { key: OTHER_GROUP, label: "Andere" }];
  return (
    <SheetScreen title="Fehlt etwas?" closeLabel="Abbrechen" keyboard gap={SPACE.l} action={{ label: "Senden", onPress: () => void send(), disabled: !ready || sending }}>
      <Segmented<SuggestionKind> value={kind} onChange={setKind} options={SUGGESTION_KINDS} />
      {kind === "source" ? (
        <>
          {interests.groups.length ? (
            <RowGroup>
              <MenuRow title="Gruppe" value={group} options={groupOptions} onChange={setGroup} />
            </RowGroup>
          ) : null}
          <ChoiceChips label="Wo" value={channel} onChange={setChannel} options={SUGGESTION_CHANNELS} />
          <TextField label="Link oder Name" value={where} onChangeText={setWhere} autoCapitalize="none" autoCorrect={false} problem={lengthProblem(where, SUGGESTION_LIMITS.where)} />
        </>
      ) : null}
      {kind === "programme" ? (
        <TextField
          label="Welcher Studiengang fehlt?"
          value={missingProgramme}
          onChangeText={setMissingProgramme}
          multiline
          lines={2}
          submitBehavior="blurAndSubmit"
          autoFocus={params.kind === "programme"}
          problem={lengthProblem(missingProgramme, SUGGESTION_LIMITS.programme)}
        />
      ) : null}
      <TextField
        label={kind === "feature" ? "Was fehlt dir?" : "Anmerkung"}
        value={text}
        onChangeText={setText}
        multiline
        lines={4}
        autoFocus={kind === "feature"}
        problem={lengthProblem(text, SUGGESTION_LIMITS.text)}
      />
      {kind === "programme" ? null : (
        <TextField label="Studiengang" value={programme} onChangeText={setProgramme} multiline lines={2} submitBehavior="blurAndSubmit" problem={lengthProblem(programme, SUGGESTION_LIMITS.programme)} />
      )}
      {problem ? (
        <Txt variant="meta" tone="warn">
          {problem}
        </Txt>
      ) : null}
      <Txt variant="meta" tone="muted">
        Geht ohne deinen Namen an den Entwickler. Schreib keine persönlichen Daten hinein. Antworten kann die App nicht.
      </Txt>
    </SheetScreen>
  );
}
